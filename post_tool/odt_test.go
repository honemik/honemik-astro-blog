package main

import (
	"encoding/xml"
	"testing"
)

func TestMixedTextKeepsDocumentOrder(t *testing.T) {
	const content = `<document><body><text>` +
		`<p>one<span>two</span>three<s c="2"/><span>four<span>five</span>six</span>seven</p>` +
		`<list><list-item><p>a<span>b</span>c</p></list-item></list>` +
		`</text></body></document>`
	var doc ODTDocument
	if err := xml.Unmarshal([]byte(content), &doc); err != nil {
		t.Fatal(err)
	}
	want := "onetwothree  fourfivesixseven\n\n- abc"
	if got := convertODTMarkdown(doc).Body; got != want {
		t.Fatalf("got %q, want %q", got, want)
	}
}
