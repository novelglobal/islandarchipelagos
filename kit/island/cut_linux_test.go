// SPDX-License-Identifier: AGPL-3.0-or-later

package main

import (
	"bytes"
	"io"
	"os"
	"path/filepath"
	"syscall"
	"testing"
	"time"
)

// the cable out part way through a picture and in again: the picture is finished with NULs and the slip starts again from its top, never from its middle
func TestAPrintCutOffStartsAgain(t *testing.T) {
	dev := filepath.Join(t.TempDir(), "lp0")
	if err := syscall.Mkfifo(dev, 0o600); err != nil {
		t.Skip(err)
	}
	slip := receipt()
	for k := range slip[10 : 10+72*200] {
		slip[10+k] = byte(k%250) + 1 // a picture whose every place can be told apart
	}
	heard := make(chan [2][]byte, 1)
	go func() {
		var got [2][]byte
		if f, err := os.Open(dev); err == nil {
			got[0] = readSome(f, 8192+4000)
			f.Close()
		}
		time.Sleep(300 * time.Millisecond) // long enough for a write to find nobody there
		if f, err := os.Open(dev); err == nil {
			got[1], _ = io.ReadAll(f)
			f.Close()
		}
		heard <- got
	}()
	if err := (&Printer{dev: dev}).Print(slip); err != nil {
		t.Fatal(err)
	}
	got := <-heard
	if !bytes.Equal(got[0], append(make([]byte, 8192), slip[:4000]...)) {
		t.Fatal("the first part is not the slip's")
	}
	nul := len(got[1]) - len(bytes.TrimLeft(got[1], "\x00"))
	if rest := got[1][nul:]; !bytes.Equal(rest, slip) {
		t.Fatalf("after the cable: %d NULs, then %d bytes of a slip of %d", nul, len(rest), len(slip))
	}
	if want := 10 + 72*200 - 4000; nul < want {
		t.Fatalf("%d NULs cannot finish a picture that waits for %d", nul, want)
	}
}
