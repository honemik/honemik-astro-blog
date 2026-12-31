package main

import (
	"archive/zip"
	"os"
	"path/filepath"
	"testing"
	"time"
)

func writeNote(t *testing.T, root, name, text string) string {
	t.Helper()
	path := filepath.Join(notesDir(root), name)
	file, err := os.Create(path)
	if err != nil {
		t.Fatal(err)
	}
	defer file.Close()
	zw := zip.NewWriter(file)
	w, _ := zw.Create("content.xml")
	w.Write([]byte(`<document><body><text><p>` + text + `</p></text></body></document>`))
	if err := zw.Close(); err != nil {
		t.Fatal(err)
	}
	return path
}

func autoStatuses(t *testing.T, root string) map[string]autoStatus {
	t.Helper()
	results, err := autoImport(root)
	if err != nil {
		t.Fatal(err)
	}
	out := map[string]autoStatus{}
	for _, r := range results {
		out[r.Name] = r.Status
	}
	return out
}

func newBlog(t *testing.T) string {
	t.Helper()
	root := t.TempDir()
	for _, dir := range []string{notesDir(root), postsDir(root)} {
		if err := os.MkdirAll(dir, 0755); err != nil {
			t.Fatal(err)
		}
	}
	for _, name := range []string{"astro.config.mjs", filepath.Join("src", "content", "config.ts")} {
		os.WriteFile(filepath.Join(root, name), nil, 0644)
	}
	return root
}

func TestAutoImportConvertsEachNoteOnce(t *testing.T) {
	root := newBlog(t)
	writeNote(t, root, "one.odt", "first")
	os.WriteFile(filepath.Join(notesDir(root), "broken.odt"), []byte("not a zip"), 0644)
	os.WriteFile(filepath.Join(notesDir(root), ".~lock.one.odt#"), nil, 0644)

	got := autoStatuses(t, root)
	if len(got) != 2 || got["one.odt"] != autoConverted || got["broken.odt"] != autoFailed {
		t.Fatalf("first run: %v", got)
	}

	posts, _ := filepath.Glob(filepath.Join(postsDir(root), "*.md"))
	if len(posts) != 1 {
		t.Fatalf("posts: %v", posts)
	}
	os.WriteFile(posts[0], []byte("edited by hand"), 0644)
	writeNote(t, root, "two.odt", "second")
	os.Rename(filepath.Join(notesDir(root), "one.odt"), filepath.Join(notesDir(root), "renamed.odt"))

	got = autoStatuses(t, root)
	if got["renamed.odt"] != autoAlreadyDone || got["two.odt"] != autoConverted {
		t.Fatalf("second run: %v", got)
	}

	writeNote(t, root, "two.odt", "second, changed")
	if got = autoStatuses(t, root); got["two.odt"] != autoChanged {
		t.Fatalf("third run: %v", got)
	}
	if data, _ := os.ReadFile(posts[0]); string(data) != "edited by hand" {
		t.Fatal("a hand-edited post was overwritten")
	}
}

func TestAutoImportKeepsAnExistingPost(t *testing.T) {
	root := newBlog(t)
	writeNote(t, root, "note.odt", "text")
	post := filepath.Join(postsDir(root), dateFromTime(time.Now())+"-note.md")
	os.WriteFile(post, []byte("existing"), 0644)

	if got := autoStatuses(t, root); got["note.odt"] != autoPostExists {
		t.Fatalf("got %v", got)
	}
	if data, _ := os.ReadFile(post); string(data) != "existing" {
		t.Fatal("the existing post was overwritten")
	}
}

func TestImportCommandUpdatesTheRecord(t *testing.T) {
	root := newBlog(t)
	path := writeNote(t, root, "note.odt", "text")
	if err := runImport([]string{path, "-root", root, "-title", "Another title"}, false); err != nil {
		t.Fatal(err)
	}
	if got := autoStatuses(t, root); got["note.odt"] != autoAlreadyDone {
		t.Fatalf("got %v", got)
	}
}
