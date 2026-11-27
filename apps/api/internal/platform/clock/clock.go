package clock

import "time"

var WIB = time.FixedZone("WIB", 7*60*60)

type Clock interface {
	Now() time.Time
}

type Real struct{}

func (Real) Now() time.Time { return time.Now().UTC() }

type Fixed struct{ At time.Time }

func (f *Fixed) Now() time.Time { return f.At }

func (f *Fixed) Advance(d time.Duration) { f.At = f.At.Add(d) }

func Day(t time.Time) time.Time {
	y, m, d := t.In(WIB).Date()
	return time.Date(y, m, d, 0, 0, 0, 0, time.UTC)
}
