package main

import (
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"sort"
	"strings"
)

const (
	notesDirName   = "note_odt"
	recordFileName = ".odt2post.json"
)

// importRecord remembers which notes were already converted, by file name.
type importRecord map[string]importRecordEntry

type importRecordEntry struct {
	Hash string `json:"hash"`
	Post string `json:"post"`
}

func notesDir(root string) string {
	return filepath.Join(root, notesDirName)
}

func loadImportRecord(root string) (importRecord, error) {
	path := filepath.Join(notesDir(root), recordFileName)
	data, err := os.ReadFile(path)
	if errors.Is(err, fs.ErrNotExist) {
		return importRecord{}, nil
	}
	if err != nil {
		return nil, err
	}
	record := importRecord{}
	if err := json.Unmarshal(data, &record); err != nil {
		return nil, fmt.Errorf("cannot read %s: %w", path, err)
	}
	if record == nil {
		record = importRecord{}
	}
	return record, nil
}

func (r importRecord) save(root string) error {
	data, err := jsonMarshalIndent(r)
	if err != nil {
		return err
	}
	path := filepath.Join(notesDir(root), recordFileName)
	temp := path + ".tmp"
	if err := os.WriteFile(temp, append(data, '\n'), 0644); err != nil {
		return err
	}
	return os.Rename(temp, path)
}

// recordImport notes a finished import when the file lives in note_odt.
func recordImport(root, file, output string) error {
	abs, err := filepath.Abs(file)
	if err != nil {
		return err
	}
	dir, err := os.Stat(filepath.Dir(abs))
	if err != nil {
		return err
	}
	notes, err := os.Stat(notesDir(root))
	if err != nil || !os.SameFile(dir, notes) {
		return nil
	}
	data, err := os.ReadFile(abs)
	if err != nil {
		return err
	}
	record, err := loadImportRecord(root)
	if err != nil {
		return err
	}
	record[filepath.Base(abs)] = importRecordEntry{Hash: hashBytes(data), Post: filepath.Base(output)}
	return record.save(root)
}

type autoStatus int

const (
	autoConverted autoStatus = iota
	autoAlreadyDone
	autoChanged
	autoPostExists
	autoFailed
)

type autoResult struct {
	Name   string
	Status autoStatus
	Post   string
	Err    error
}

// autoImport converts every note that has no record yet. It never overwrites a
// post, because posts are often edited by hand after the conversion.
func autoImport(root string) ([]autoResult, error) {
	entries, err := os.ReadDir(notesDir(root))
	if err != nil {
		return nil, err
	}
	record, err := loadImportRecord(root)
	if err != nil {
		return nil, err
	}
	known := map[string]string{}
	for _, entry := range record {
		known[entry.Hash] = entry.Post
	}

	var names []string
	for _, entry := range entries {
		name := entry.Name()
		if !entry.IsDir() && !strings.HasPrefix(name, ".") && !strings.HasPrefix(name, "~") && strings.EqualFold(filepath.Ext(name), ".odt") {
			names = append(names, name)
		}
	}
	sort.Strings(names)

	var results []autoResult
	for _, name := range names {
		result := autoImportFile(root, name, record, known)
		if result.Status == autoConverted {
			if err := recordImport(root, filepath.Join(notesDir(root), name), result.Post); err != nil {
				result.Err = fmt.Errorf("converted, but the record was not saved: %w", err)
				result.Status = autoFailed
			}
		}
		results = append(results, result)
	}
	return results, nil
}

func autoImportFile(root, name string, record importRecord, known map[string]string) autoResult {
	path := filepath.Join(notesDir(root), name)
	fail := func(err error) autoResult { return autoResult{Name: name, Status: autoFailed, Err: err} }

	data, err := os.ReadFile(path)
	if err != nil {
		return fail(err)
	}
	hash := hashBytes(data)
	if post, ok := known[hash]; ok {
		return autoResult{Name: name, Status: autoAlreadyDone, Post: post}
	}
	if entry, ok := record[name]; ok {
		return autoResult{Name: name, Status: autoChanged, Post: entry.Post}
	}

	opts := defaultImportOptions()
	opts.File = path
	opts.Root = root
	opts.DryRun = true
	preview, _, err := prepareImport(opts, map[string]bool{})
	if err != nil {
		return fail(err)
	}
	if fileExists(preview.Output) {
		return autoResult{Name: name, Status: autoPostExists, Post: filepath.Base(preview.Output)}
	}
	opts.DryRun = false
	result, err := writeImport(opts, map[string]bool{})
	if err != nil {
		return fail(err)
	}
	known[hash] = filepath.Base(result.Output)
	return autoResult{Name: name, Status: autoConverted, Post: filepath.Base(result.Output)}
}

func runAuto(args []string) error {
	var opts commonOptions
	flags := flag.NewFlagSet("auto", flag.ExitOnError)
	addCommonFlags(flags, &opts)
	if _, err := parseFlagSet(flags, args); err != nil {
		return err
	}
	root, err := resolveBlogRoot(opts.Root)
	if err != nil {
		return err
	}
	results, err := autoImport(root)
	if errors.Is(err, fs.ErrNotExist) {
		return fmt.Errorf("找不到資料夾 %s", notesDir(root))
	}
	if err != nil {
		return err
	}
	return printAutoResults(results)
}

func printAutoResults(results []autoResult) error {
	counts := map[autoStatus]int{}
	for _, r := range results {
		counts[r.Status]++
		switch r.Status {
		case autoConverted:
			fmt.Printf("已轉換  %s -> src/content/posts/%s\n", r.Name, r.Post)
		case autoChanged:
			fmt.Printf("略過    %s：轉換後又修改過。為了不蓋掉文章 %s，請自行用 import 重新轉換。\n", r.Name, r.Post)
		case autoPostExists:
			fmt.Printf("略過    %s：文章 %s 已經存在，沒有覆寫。\n", r.Name, r.Post)
		case autoFailed:
			fmt.Printf("失敗    %s：%v\n", r.Name, r.Err)
		}
	}
	if counts[autoConverted] == 0 && counts[autoFailed] == 0 {
		fmt.Printf("%s 裡沒有新的檔案要轉換。\n", notesDirName)
	}
	fmt.Printf("\n新轉換 %d 篇，先前已轉換 %d 篇，略過 %d 篇，失敗 %d 篇。\n",
		counts[autoConverted], counts[autoAlreadyDone], counts[autoChanged]+counts[autoPostExists], counts[autoFailed])
	if counts[autoFailed] > 0 {
		return fmt.Errorf("%d 個檔案轉換失敗", counts[autoFailed])
	}
	return nil
}
