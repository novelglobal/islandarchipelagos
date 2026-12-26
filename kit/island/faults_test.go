// SPDX-License-Identifier: AGPL-3.0-or-later

package main

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"testing"
	"time"
)

// a print that came out comes out once, however often the word that it did is lost, and across a restart; the site is told as soon as it can hear
func TestAPrintToldLateIsNotPrintedAgain(t *testing.T) {
	job := map[string]any{"job": "j1", "code": "DA-7K2Q", "escpos": base64.StdEncoding.EncodeToString([]byte("\x1b@HELLO\n\x1dVB\x00"))}
	give, lose, told := []map[string]any{job}, true, 0
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if strings.HasSuffix(r.URL.Path, "/jobs/j1") {
			if lose {
				w.WriteHeader(502)
				return
			}
			told++
			w.Write([]byte(`{"ok":true}`))
			return
		}
		if len(give) == 0 {
			w.WriteHeader(204)
			return
		}
		w.Header().Set("content-type", "application/json")
		json.NewEncoder(w).Encode(give[0])
		give = give[1:]
	}))
	defer srv.Close()
	a, dir := testApp(t, srv.URL)
	a.update(func(c *Config) { c.Printer, c.Token = "isle", "tok" })
	a.pullStep(0)
	give = append(give, job)
	a.pullStep(0)
	if n := len(slips(t, dir)); n != 1 {
		t.Fatalf("printed %d times", n)
	}
	lose = false
	a.pullStep(0)
	if told == 0 {
		t.Fatal("the site was never told")
	}
	was := told
	a.pullStep(0)
	if told != was {
		t.Fatal("told again with nothing new to say")
	}
	// started again, and the same print sent once more
	cfg, err := loadConfig(a.path)
	if err != nil {
		t.Fatal(err)
	}
	cfg.Server, cfg.Printer, cfg.Token = srv.URL, "isle", "tok"
	b := &App{cfg: cfg, path: a.path, pr: newPrinter(), asks: make(chan string, 4)}
	give = append(give, job)
	b.pullStep(0)
	if n := len(slips(t, dir)); n != 1 || b.conf().Printed != 1 || told != was+1 {
		t.Fatalf("after a restart: %d slips, %d counted, told %d", n, b.conf().Printed, told)
	}
	// the same number on another print is another print
	give = append(give, map[string]any{"job": "j1", "code": "DA-7K2R", "escpos": job["escpos"]})
	b.pullStep(0)
	if n := len(slips(t, dir)); n != 2 {
		t.Fatalf("another print under an old number: %d slips", n)
	}
}

// half the site's new files copied and then no more: the shelf in use stays whole, as it was; the next copy goes on from there
func TestAShelfCopiedHalfWayChangesNothing(t *testing.T) {
	files := map[string][]byte{"cart.html": []byte("page 1"), "cart.js": []byte("code 1"), "keep.js": []byte("same")}
	s := &shelfSite{files: files, feeds: map[string]string{}}
	stop, asked := false, map[string]int{}
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/shelf.json" {
			asked[r.URL.Path]++
			if stop && len(asked) > 1 { // the first file comes, whichever it is, and the second does not
				w.WriteHeader(503)
				return
			}
		}
		s.ServeHTTP(w, r)
	}))
	defer srv.Close()
	a, dir := testApp(t, srv.URL)
	t.Setenv("ISLAND_SHELF", filepath.Join(dir, "shelf"))
	t.Setenv("ISLAND_LISTEN", "127.0.0.1:0")
	p := &portal{a: a}
	get := func(u string) string {
		w := httptest.NewRecorder()
		p.ServeHTTP(w, httptest.NewRequest("GET", u, nil))
		if w.Code != 200 {
			return "status " + strconv.Itoa(w.Code)
		}
		return w.Body.String()
	}
	if err := a.shelfSync(srv.URL); err != nil {
		t.Fatal(err)
	}
	files["cart.html"], files["cart.js"] = []byte("page 2"), []byte("code 2")
	stop, asked = true, map[string]int{}
	if err := a.shelfSync(srv.URL); err == nil {
		t.Fatal("a copy that stopped was called whole")
	}
	if h, j := get("/cart.html"), get("/cart.js"); h != "page 1" || j != "code 1" || get("/keep.js") != "same" {
		t.Fatalf("after a copy that stopped: %q with %q", h, j)
	}
	stop, asked = false, map[string]int{}
	if err := a.shelfSync(srv.URL); err != nil {
		t.Fatal(err)
	}
	if h, j := get("/cart.html"), get("/cart.js"); h != "page 2" || j != "code 2" || get("/keep.js") != "same" || asked["/keep.js"] != 0 || len(asked) != 1 {
		t.Fatalf("the next copy: %q with %q, %v", h, j, asked)
	}
}

// an island whose shelf was kept the old way, by name, serves it as before and does not fetch it all again
func TestAShelfKeptByNameStillServes(t *testing.T) {
	s := &shelfSite{files: map[string][]byte{"cart.html": []byte("page 1"), "stacks/a.json": []byte("{}")}, feeds: map[string]string{}}
	fetched := 0
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/shelf.json" {
			fetched++
		}
		s.ServeHTTP(w, r)
	}))
	defer srv.Close()
	a, dir := testApp(t, srv.URL)
	sh := filepath.Join(dir, "shelf")
	t.Setenv("ISLAND_SHELF", sh)
	t.Setenv("ISLAND_LISTEN", "127.0.0.1:0")
	for n, b := range s.files {
		writeAtomic(filepath.Join(sh, "files", filepath.FromSlash(n)), b)
	}
	writeAtomic(filepath.Join(sh, "shelf.json"), s.list())
	get := func() string {
		w := httptest.NewRecorder()
		(&portal{a: a}).ServeHTTP(w, httptest.NewRequest("GET", "/cart.html", nil))
		return w.Body.String()
	}
	if get() != "page 1" {
		t.Fatalf("before a copy: %q", get())
	}
	if err := a.shelfSync(srv.URL); err != nil || fetched != 0 || get() != "page 1" {
		t.Fatalf("after: %v, %d fetched, %q", err, fetched, get())
	}
	if _, err := os.Stat(filepath.Join(sh, "files", "cart.html")); err == nil {
		t.Fatal("kept twice")
	}
}

// the entry says open when the site lists the island as open, and closed when it does not; a site that does not say changes nothing
func TestEntrySaysOpen(t *testing.T) {
	say := ""
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if say != "" {
			w.Header().Set("x-open", say)
		}
		w.WriteHeader(204)
	}))
	defer srv.Close()
	a, _ := testApp(t, srv.URL)
	a.update(func(c *Config) { c.Printer, c.Token = "isle", "tok" })
	for _, k := range []struct {
		say  string
		open bool
	}{{"", false}, {"1", true}, {"", true}, {"0", false}} {
		say = k.say
		a.pullStep(0)
		s, err := a.entry()
		if err != nil {
			t.Fatal(err)
		}
		if e, err := verifyEntry(s, time.Now()); err != nil || e.Open != k.open {
			t.Fatalf("told %q: open %v, %v", k.say, e.Open, err)
		}
	}
}

// a print's own bytes go to the printer as they came, after the same NULs as ever
func TestPrintBytesAsEver(t *testing.T) {
	dev := filepath.Join(t.TempDir(), "lp0")
	os.WriteFile(dev, nil, 0o644)
	slip := receipt()
	if err := (&Printer{dev: dev}).Print(slip); err != nil {
		t.Fatal(err)
	}
	if got, _ := os.ReadFile(dev); !bytes.Equal(got, append(make([]byte, 8192), slip...)) {
		t.Fatalf("%d bytes for a slip of %d", len(got), len(slip))
	}
}

func readSome(f *os.File, n int) []byte {
	b := make([]byte, n)
	k, _ := io.ReadFull(f, b)
	return b[:k]
}

// a run that prints to a folder asks no real site
func TestATryAsksNoRealSite(t *testing.T) {
	t.Setenv("ISLAND_SITE", "")
	t.Setenv("ISLAND_DRY_DIR", t.TempDir())
	if s := firstSite(); s != "http://127.0.0.1:9" {
		t.Fatalf("a try would ask %s", s)
	}
	t.Setenv("ISLAND_SITE", "http://127.0.0.1:8787/")
	if s := firstSite(); s != "http://127.0.0.1:8787" {
		t.Fatal(s)
	}
	t.Setenv("ISLAND_SITE", "")
	t.Setenv("ISLAND_DRY_DIR", "")
	if s := firstSite(); s != "https://novel.global" {
		t.Fatal(s)
	}
}
