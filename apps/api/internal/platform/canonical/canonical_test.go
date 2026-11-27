package canonical

import (
	"errors"
	"testing"
)

func TestCanonicalize_RFC8785_SortsKeysByUTF16CodeUnits(t *testing.T) {
	in := `{
		"\u20ac": "Euro Sign",
		"\r": "Carriage Return",
		"\ufb33": "Hebrew Letter Dalet With Dagesh",
		"1": "One",
		"\ud83d\ude00": "Emoji: Grinning Face",
		"\u0080": "Control",
		"\u00f6": "Latin Small Letter O With Diaeresis"
	}`
	want := "{\"\\r\":\"Carriage Return\",\"1\":\"One\",\"\u0080\":\"Control\",\"\u00f6\":\"Latin Small Letter O With Diaeresis\",\"\u20ac\":\"Euro Sign\",\"\U0001F600\":\"Emoji: Grinning Face\",\"\ufb33\":\"Hebrew Letter Dalet With Dagesh\"}"
	assertCanonical(t, in, want)
}

func TestCanonicalize_RFC8785_EscapesStrings(t *testing.T) {
	in := `{"string":"\u20ac$\u000F\u000aA'\u0042\u0022\u005c\\\"\/"}`
	want := "{\"string\":\"\u20ac$\\u000f\\nA'B\\\"\\\\\\\\\\\"/\"}"
	assertCanonical(t, in, want)
}

func TestCanonicalize_RemovesWhitespaceAndSortsNestedObjects(t *testing.T) {
	in := "{ \"b\" : [ 3, { \"z\": true, \"a\": false } ], \"a\" : -12 }"
	assertCanonical(t, in, `{"a":-12,"b":[3,{"a":false,"z":true}]}`)
}

func TestCanonicalize_WritesHTMLCharactersLiterally(t *testing.T) {
	got, err := Marshal(map[string]string{"q": "<a & b>"})
	if err != nil || string(got) != `{"q":"<a & b>"}` {
		t.Fatalf("got %s, %v", got, err)
	}
}

func TestCanonicalize_RejectsValuesOutsideThePayloadSubset(t *testing.T) {
	cases := map[string]error{
		`{"a":null}`:             ErrNull,
		`{"a":4.5}`:              ErrNotInteger,
		`{"a":1e3}`:              ErrNotInteger,
		`{"a":9007199254740993}`: ErrNotInteger,
		`{"a":1} {"b":2}`:        ErrTrailing,
	}
	for in, want := range cases {
		if _, err := Canonicalize([]byte(in)); !errors.Is(err, want) {
			t.Errorf("%s: got %v, want %v", in, err, want)
		}
	}
}

func TestMarshal_IsStableForEqualData(t *testing.T) {
	a, _ := Marshal(map[string]any{"x": 1, "y": []int{1, 2}, "w": "z"})
	b, _ := Marshal(map[string]any{"w": "z", "y": []int{1, 2}, "x": 1})
	if string(a) != string(b) {
		t.Fatalf("%s != %s", a, b)
	}
}

func assertCanonical(t *testing.T, in, want string) {
	t.Helper()
	got, err := Canonicalize([]byte(in))
	if err != nil {
		t.Fatal(err)
	}
	if string(got) != want {
		t.Fatalf("got  %s\nwant %s", got, want)
	}
}
