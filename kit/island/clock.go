// SPDX-License-Identifier: AGPL-3.0-or-later

package main

// The time. A Pi keeps none while it is off: with no internet it starts again from whenever it last ran, or from years ago. So the
// island goes by the last word it had: from novel.global (each answer carries the time), or from its keeper's phone at setup.
// Between words it counts on by itself, and it never starts from before the last word it kept (Seen, in its settings).
// Passes, prints made offline and the island's entry all use this time.

import (
	"net/http"
	"strconv"
	"sync"
	"time"
)

// nothing before this was ever an island's time
var clockLeast = time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)

type wordOfTime struct {
	mu    sync.Mutex
	told  time.Time // the last word, and when it came (counted on by the Pi's own steady count, whatever its clock is set to)
	at    time.Time
	floor time.Time // the last word kept from before this start
	from  time.Time // this start
}

var clock = wordOfTime{from: time.Now()}

func (k *wordOfTime) now() time.Time {
	k.mu.Lock()
	defer k.mu.Unlock()
	if !k.at.IsZero() {
		return k.told.Add(time.Since(k.at))
	}
	if t := time.Now(); !t.Before(k.floor) {
		return t
	}
	return k.floor.Add(time.Since(k.from))
}

func (k *wordOfTime) sure() bool {
	k.mu.Lock()
	defer k.mu.Unlock()
	return !k.at.IsZero()
}

func (k *wordOfTime) hear(t time.Time) bool {
	if t.Before(clockLeast) {
		return false
	}
	k.mu.Lock()
	defer k.mu.Unlock()
	k.told, k.at = t, time.Now()
	return true
}

func (k *wordOfTime) keepFrom(sec int64) {
	k.mu.Lock()
	defer k.mu.Unlock()
	k.floor, k.from = time.Unix(sec, 0), time.Now()
}

// hearSite: the time in a site's answer, kept in the settings four times a day so the next start has it
func (a *App) hearSite(r *Reply) {
	if r.Date.IsZero() || !clock.hear(r.Date) {
		return
	}
	a.siteTold.Store(true)
	if d := r.Date.Unix() - a.conf().Seen; d > 6*3600 || d < -3600 {
		a.update(func(*Config) {})
	}
}

// hearKeeper: the time on the keeper's phone (milliseconds), sent with the slip key; the site's own word stands over it
func (a *App) hearKeeper(ms string) {
	n, err := strconv.ParseInt(ms, 10, 64)
	if err != nil || n > 1<<43 || a.siteTold.Load() || !clock.hear(time.UnixMilli(n)) {
		return
	}
	a.update(func(*Config) {})
}

func dateOf(h http.Header) time.Time {
	t, err := http.ParseTime(h.Get("date"))
	if err != nil {
		return time.Time{}
	}
	return t
}
