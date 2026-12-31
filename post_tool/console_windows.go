package main

import (
	"syscall"
	"unsafe"
)

// openedByDoubleClick reports whether this program is alone in its console
// window, so the window would close as soon as the program ends.
func openedByDoubleClick() bool {
	proc := syscall.NewLazyDLL("kernel32.dll").NewProc("GetConsoleProcessList")
	var ids [2]uint32
	count, _, _ := proc.Call(uintptr(unsafe.Pointer(&ids[0])), uintptr(len(ids)))
	return count == 1
}
