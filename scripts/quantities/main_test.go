package main

import (
	"testing"

	"github.com/DimaKorshikov/rulemma/embedded"
)

func TestCountFormsAcceptsIndeclinableNoun(t *testing.T) {
	engine, err := embedded.Load()
	if err != nil {
		t.Fatal(err)
	}
	lem := dictionary{Lemmatizer: engine}
	want := forms{"такси", "такси", "такси"}
	if got := lem.countForms("такси"); got != want {
		t.Errorf("countForms(такси) = %q, want %q", got, want)
	}
}
