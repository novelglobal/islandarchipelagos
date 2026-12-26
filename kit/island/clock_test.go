// SPDX-License-Identifier: AGPL-3.0-or-later

package main

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"net/url"
	"path/filepath"
	"strconv"
	"strings"
	"testing"
	"time"
)

func stillClock(t *testing.T) {
	set := func() { clock = wordOfTime{from: time.Now()} }
	set()
	t.Cleanup(set)
}

func near(a, b time.Time) bool { d := a.Sub(b); return d > -5*time.Second && d < 5*time.Second }

// a Pi whose clock is forty days behind: the first answer from the site puts its entry right, and dates the prints it made before that
func TestTheSiteGivesTheTime(t *testing.T) {
	stillClock(t)
	real := time.Now().Add(40 * 24 * time.Hour).Truncate(time.Second)
	var sent struct{ Prints []map[string]any }
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("date", real.UTC().Format(http.TimeFormat))
		if strings.HasSuffix(r.URL.Path, "/outbox") {
			json.NewDecoder(r.Body).Decode(&sent)
			return
		}
		w.WriteHeader(204)
	}))
	defer srv.Close()
	a, dir := testApp(t, srv.URL)
	t.Setenv("ISLAND_SHELF", filepath.Join(dir, "shelf"))
	outboxNext = time.Time{}
	a.update(func(c *Config) { c.Printer, c.Token = "isle", "tok" })
	a.outbox("DA-7K2Q", "tarot", receipt())
	a.pullStep(0)
	s, _ := a.entry()
	if e, err := verifyEntry(s, real); err != nil || !near(time.Unix(e.At, 0), real) {
		t.Fatalf("the entry: %v, signed %v from now", err, time.Unix(e.At, 0).Sub(real))
	}
	if len(sent.Prints) != 1 {
		t.Fatalf("sent %d", len(sent.Prints))
	}
	if at, _ := sent.Prints[0]["at"].(float64); !near(time.Unix(int64(at), 0), real) || sent.Prints[0]["run"] != nil || len(sent.Prints[0]["id"].(string)) != 24 {
		t.Fatalf("a print made before: %v", sent.Prints[0])
	}
	// started again with no internet: the clock back where it was, the island goes on from the last word it kept
	c, _ := loadConfig(a.path)
	clock = wordOfTime{}
	clock.keepFrom(c.Seen)
	if !near(clock.now(), real) || clock.sure() {
		t.Fatalf("after a restart: %v out", clock.now().Sub(real))
	}
}

// with no internet the keeper's phone gives the time, with the slip key; nobody else's does, and passes go by it
func TestTheKeeperGivesTheTime(t *testing.T) {
	stillClock(t)
	real := time.Now().Add(200 * 24 * time.Hour)
	a, _ := testApp(t, "https://example.org")
	a.update(func(c *Config) { c.Mode, c.PassKey = "offline", "k3y-island" })
	p := &portal{a: a}
	post := func(key string, at time.Time) {
		r := httptest.NewRequest("POST", "http://10.42.0.1/setup", strings.NewReader(url.Values{"pass": {key}, "do": {"pause"}, "t": {strconv.FormatInt(at.UnixMilli(), 10)}}.Encode()))
		r.Header.Set("content-type", "application/x-www-form-urlencoded")
		p.ServeHTTP(httptest.NewRecorder(), r)
	}
	post("not the key", real)
	if !near(clock.now(), time.Now()) {
		t.Fatal("a stranger set the clock")
	}
	post(a.conf().SetupPass, real)
	if !near(clock.now(), real) {
		t.Fatalf("the keeper's time not taken: %v out", clock.now().Sub(real))
	}
	post(a.conf().SetupPass, time.UnixMilli(0))
	if !near(clock.now(), real) {
		t.Fatal("a phone with no time of its own set the clock")
	}
	r := httptest.NewRequest("GET", "http://10.42.0.1/pass?c="+pass3("k3y-island", passDay(real), 40), nil)
	r.Header.Set("x-island", "1")
	w := httptest.NewRecorder()
	p.ServeHTTP(w, r)
	if !strings.HasPrefix(w.Body.String(), "PASS · "+pass3("k3y-island", passDay(real), 40)) {
		t.Fatalf("today's pass: %q", w.Body.String())
	}
	if d := time.Unix(a.conf().Seen, 0); !near(d, real) {
		t.Fatalf("not kept for the next start: %v", d)
	}
	page := httptest.NewRecorder()
	p.ServeHTTP(page, httptest.NewRequest("GET", "http://10.42.0.1/setup", nil))
	if !strings.Contains(page.Body.String(), `<input type="hidden" name="t">`) {
		t.Fatal("the keeper's page does not send the time")
	}
}
