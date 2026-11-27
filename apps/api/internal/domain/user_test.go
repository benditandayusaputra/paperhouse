package domain

import (
	"testing"
	"time"
)

func TestUser_Initials(t *testing.T) {
	cases := map[string]string{"Nadia Putri": "NP", "Dr. Rina Kartika": "RK", "yusuf": "Y", "Made Kevin Darmawan": "KD"}
	for name, want := range cases {
		if got := (User{Name: name}).Initials(); got != want {
			t.Errorf("%s: got %s, want %s", name, got, want)
		}
	}
}

func TestUser_HomePath_F1_4_NewUserGoesToOnboarding(t *testing.T) {
	now := time.Now()
	cases := []struct {
		user User
		want string
	}{
		{User{Caps: Capabilities{Student: true}}, "/onboarding"},
		{User{OnboardedAt: &now, Caps: Capabilities{Student: true}, LastView: ViewStudent}, "/student"},
		{User{OnboardedAt: &now, Caps: Capabilities{Student: true, Owner: true}, LastView: ViewOwner}, "/owner"},
		{User{OnboardedAt: &now, Caps: Capabilities{Owner: true}, LastView: ViewStudent}, "/owner"},
		{User{OnboardedAt: &now, Caps: Capabilities{Admin: true}}, "/admin/domains"},
	}
	for _, c := range cases {
		if got := c.user.HomePath(); got != c.want {
			t.Errorf("%+v: got %s, want %s", c.user.Caps, got, c.want)
		}
	}
}

func TestSafeReturnTo_RejectsOffSitePaths(t *testing.T) {
	for in, want := range map[string]string{
		"/student/explore?q=x": "/student/explore?q=x",
		"//evil.example":       "",
		"https://evil.example": "",
		"/\\evil":              "",
		"":                     "",
	} {
		if got := SafeReturnTo(in); got != want {
			t.Errorf("%q: got %q", in, got)
		}
	}
}

func TestNormalizeProfile_F1_4_Limits(t *testing.T) {
	p, fields := NormalizeProfile(Profile{Name: " Nadia Putri ", Skills: []string{"Python", "python", "  Survey   design "}})
	if len(fields) != 0 || p.Name != "Nadia Putri" || len(p.Skills) != 2 || p.Skills[1] != "Survey design" {
		t.Fatalf("got %+v %v", p, fields)
	}
	skills := make([]string, 13)
	for i := range skills {
		skills[i] = string(rune('a'+i)) + "skill"
	}
	_, fields = NormalizeProfile(Profile{Name: "N", Semester: 15, Skills: skills, Bio: string(make([]rune, 281))})
	for _, key := range []string{"name", "semester", "skills", "bio"} {
		if fields[key] == "" {
			t.Errorf("expected an error for %s", key)
		}
	}
}

func TestEmailDomainAndName(t *testing.T) {
	if EmailDomain("Nadia.Putri@Student.Demo.ac.id") != "student.demo.ac.id" {
		t.Fatal("domain not lower-cased")
	}
	if NameFromIdentity("", "np@demo.ac.id") != "np" || NameFromIdentity("Nadia Putri", "x@y") != "Nadia Putri" {
		t.Fatal("name fallback")
	}
}

func TestUser_GreetingName(t *testing.T) {
	for name, want := range map[string]string{"Dr. Rina Kartika": "Dr. Kartika", "Nadia Putri": "Nadia", "Prof. Ani": "Prof. Ani"} {
		if got := (User{Name: name}).GreetingName(); got != want {
			t.Errorf("%s: got %s", name, got)
		}
	}
}
