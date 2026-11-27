package main

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/domain"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/platform/signer"
)

type person struct {
	id, email, name, title, program string
	semester                        int
	student, owner, admin           bool
	view                            string
	skills                          []string
}

const (
	campus  = "Universitas Demo Nusantara"
	faculty = "Faculty of Computing"
)

var people = []person{
	{id: "019a0000-0000-7000-8000-000000000001", email: "nadia.putri@student.demo.ac.id", name: "Nadia Putri", program: "Information Systems", semester: 5, student: true, view: "student", skills: []string{"Python", "Survey design", "Data cleaning", "Figma"}},
	{id: "019a0000-0000-7000-8000-000000000002", email: "rina.kartika@demo.ac.id", name: "Dr. Rina Kartika", title: "Lecturer in Information Systems", owner: true, view: "owner"},
	{id: "019a0000-0000-7000-8000-000000000003", email: "yusuf.hakim@demo.ac.id", name: "Yusuf Hakim", title: "Faculty administrator", admin: true, view: "owner"},
	{id: "019a0000-0000-7000-8000-000000000004", email: "fajar.pratama@student.demo.ac.id", name: "Fajar Pratama", title: "Student research lead", program: "Computer Science", semester: 7, student: true, owner: true, view: "owner", skills: []string{"Arduino", "Python", "Data analysis"}},
	{id: "019a0000-0000-7000-8000-000000000005", email: "bima.santoso@student.demo.ac.id", name: "Bima Santoso", program: "Computer Science", semester: 5, student: true, view: "student", skills: []string{"Python", "Web scraping", "GPS data"}},
	{id: "019a0000-0000-7000-8000-000000000006", email: "clara.wijaya@student.demo.ac.id", name: "Clara Wijaya", program: "Information Systems", semester: 3, student: true, view: "student", skills: []string{"Survey design", "SPSS"}},
	{id: "019a0000-0000-7000-8000-000000000007", email: "dimas.aryanto@student.demo.ac.id", name: "Dimas Aryanto", program: "Computer Science", semester: 5, student: true, view: "student", skills: []string{"Interviewing"}},
	{id: "019a0000-0000-7000-8000-000000000008", email: "elsa.maharani@student.demo.ac.id", name: "Elsa Maharani", program: "Information Systems", semester: 7, student: true, view: "student", skills: []string{"Literature review"}},
	{id: "019a0000-0000-7000-8000-000000000009", email: "hendra.wijaya@demo.ac.id", name: "Dr. Hendra Wijaya", title: "Lecturer in Computer Science", owner: true, view: "owner"},
}

func id(n string) string { return "019a0000-0000-7000-8001-" + n }

type seeder struct {
	tx     pgx.Tx
	ctx    context.Context
	anchor time.Time
	start  time.Time
	err    error
}

func (s *seeder) exec(sql string, args ...any) {
	if s.err != nil {
		return
	}
	_, s.err = s.tx.Exec(s.ctx, sql, args...)
}

func (s *seeder) day(offset int) time.Time { return s.start.AddDate(0, 0, offset) }

func Seed(ctx context.Context, pool *pgxpool.Pool, anchor time.Time, reset bool, sign *signer.Signer, baseURL string) error {
	tx, err := pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	if reset {
		if _, err := tx.Exec(ctx, `TRUNCATE users, skills, campus_domains, blocked_signins, audit_events RESTART IDENTITY CASCADE`); err != nil {
			return err
		}
	} else {
		var n int
		if err := tx.QueryRow(ctx, `SELECT count(*) FROM users`).Scan(&n); err != nil {
			return err
		}
		if n > 0 {
			return errors.New("the database already has users; run with -reset to replace them")
		}
	}
	weekday := (int(anchor.Weekday()) + 6) % 7
	s := &seeder{tx: tx, ctx: ctx, anchor: anchor, start: anchor.AddDate(0, 0, -weekday-49)}
	s.users()
	s.projects()
	s.finalDay()
	s.applications()
	s.exec(`SELECT setval('agreement_code_seq', 11)`)
	s.exec(`SELECT setval('record_code_seq', 1, false)`)
	s.acceptNadia()
	if s.err != nil {
		return s.err
	}
	if err := tx.Commit(ctx); err != nil {
		return err
	}
	return story(ctx, pool, sign, s.start, baseURL)
}

func (s *seeder) users() {
	s.exec(`INSERT INTO campus_domains (domain, audience) VALUES ('demo.ac.id', 'staff'), ('student.demo.ac.id', 'students')`)
	onboarded := s.anchor.AddDate(0, 0, -120)
	for _, p := range people {
		s.exec(`
INSERT INTO users (id, email, email_domain, name, is_student, is_owner, is_admin, last_view, title, program, semester,
                   faculty, campus, discoverable, signing_ack_at, onboarded_at, created_at)
VALUES ($1, $2::text, split_part($2::text, '@', 2), $3, $4, $5, $6, $7, NULLIF($8, ''), NULLIF($9, ''), NULLIF($10, 0),
        $11, $12, $4, $13, $13, $13)`,
			p.id, p.email, p.name, p.student, p.owner, p.admin, p.view, p.title, p.program, p.semester, faculty, campus, onboarded)
		for i, skill := range p.skills {
			s.exec(`INSERT INTO skills (name) VALUES ($1) ON CONFLICT (name) DO NOTHING`, skill)
			s.exec(`INSERT INTO user_skills (user_id, skill_id, position) SELECT $1, id, $3 FROM skills WHERE name = $2`, p.id, skill, i)
		}
	}
}

type need struct {
	id, typ, status, title, description, workMode, coauthor string
	roles, skills                                           []string
	hours, weeks, slots, target, minutes, qty               int
	funds                                                   int64
	informantMode, item                                     string
	applyBy                                                 *time.Time
	ack                                                     bool
}

func (s *seeder) project(pid, slug, owner, title, abstract, program, status string, start, end, published *time.Time, needs ...need) {
	s.exec(`
INSERT INTO projects (id, slug, owner_id, title, abstract, faculty, program, start_date, end_date, status, published_at,
                      closed_at, created_at, updated_at)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8::date, $9::date, $10::text, $11::timestamptz, CASE WHEN $10::text = 'closed' THEN $9::date END,
        COALESCE($11::timestamptz, $12::timestamptz), COALESCE($11::timestamptz, $12::timestamptz))`,
		pid, slug, owner, title, abstract, faculty, program, start, end, status, published, s.anchor.AddDate(0, 0, -26))
	for i, n := range needs {
		s.exec(`
INSERT INTO needs (id, project_id, type, status, title, description, hours_per_week, duration_weeks, slots, work_mode, apply_by,
                   recognition_ack, recognition_coauthor, informant_target, session_minutes, informant_mode,
                   resource_item, resource_qty_needed, funds_target, created_at)
VALUES ($1, $2, $3, $4, $5, $6, NULLIF($7, 0), NULLIF($8, 0), NULLIF($9, 0), NULLIF($10, ''), $11,
        $12, NULLIF($13, ''), NULLIF($14, 0), NULLIF($15, 0), NULLIF($16, ''), NULLIF($17, ''), NULLIF($18, 0),
        NULLIF($20::bigint, 0), $19)`,
			n.id, pid, n.typ, n.status, n.title, n.description, n.hours, n.weeks, n.slots, n.workMode, n.applyBy,
			n.ack, n.coauthor, n.target, n.minutes, n.informantMode, n.item, n.qty, s.anchor.AddDate(0, 0, -30+i), n.funds)
		for j, skill := range n.skills {
			s.exec(`INSERT INTO skills (name) VALUES ($1) ON CONFLICT (name) DO NOTHING`, skill)
			s.exec(`INSERT INTO need_skills (need_id, skill_id, position) SELECT $1, id, $3 FROM skills WHERE name = $2`, n.id, skill, j)
		}
		for _, role := range n.roles {
			s.exec(`INSERT INTO need_credit_roles (need_id, credit_role) VALUES ($1, $2)`, n.id, role)
		}
	}
}

func ptr(t time.Time) *time.Time { return &t }

const (
	commuting      = "019a0000-0000-7000-8001-000000000101"
	commutingNeed  = "019a0000-0000-7000-8001-000000000201"
	commutingFunds = "019a0000-0000-7000-8001-000000000211"
	rina           = "019a0000-0000-7000-8000-000000000002"
	commutingTitle = "Mapping student commuting patterns in Greater Jakarta"
)

func (s *seeder) projects() {
	published := ptr(s.day(-21))
	s.project(commuting, "mapping-student-commuting-patterns-in-greater-jakarta-7f3k", rina, commutingTitle,
		"We map how students travel to campus across Greater Jakarta, using a travel survey, GPS logs and interviews, to inform shuttle routes and class scheduling.",
		"Information Systems", domain.ProjectOpen, ptr(s.start), ptr(s.day(55)), published,
		need{id: commutingNeed, typ: "assistant", status: "open", title: "Research assistant, data collection",
			description: "Run the travel survey, organise GPS logger handovers and keep the dataset clean.",
			roles:       []string{"investigation", "data_curation", "visualization"}, skills: []string{"Survey design", "Python basics", "Google Sheets"},
			hours: 8, weeks: 8, slots: 2, workMode: "both", applyBy: ptr(s.anchor.AddDate(0, 0, 14)), ack: true, coauthor: "if the data chapter is published"},
		need{id: id("000000000202"), typ: "informant", status: "open", title: "Commuting students",
			description: "Students who travel more than 45 minutes to campus.", target: 20, minutes: 30, informantMode: "both"},
		need{id: id("000000000203"), typ: "resources", status: "open", title: "GPS loggers",
			description: "Battery-powered GPS loggers lent for two weeks.", item: "GPS logger", qty: 2},
		need{id: commutingFunds, typ: "funds", status: "open", title: "Field transport",
			description: "Bus and KRL fares to interview commuters in Bekasi and Depok.", funds: 2_500_000},
	)
	s.project(id("000000000102"), "peer-tutoring-attendance-patterns-k8m2", rina, "Peer tutoring attendance patterns",
		"Which students come to peer tutoring, and what keeps them coming back.",
		"Information Systems", domain.ProjectOngoing, ptr(s.anchor.AddDate(0, 0, -92)), ptr(s.anchor.AddDate(0, 0, -1)), ptr(s.anchor.AddDate(0, 0, -100)),
		need{id: id("000000000204"), typ: "assistant", status: "closed", title: "Attendance data assistant",
			roles: []string{"data_curation"}, skills: []string{"Google Sheets"}, hours: 4, weeks: 12, slots: 1, workMode: "onsite",
			applyBy: ptr(s.anchor.AddDate(0, 0, -95)), ack: true},
	)
	s.project(id("000000000103"), "wayfinding-for-first-year-students-p4q9", rina, "Wayfinding for first-year students",
		"How first-year students find rooms in their first month.", "Information Systems", domain.ProjectDraft, nil, nil, nil,
		need{id: id("000000000205"), typ: "assistant", status: "draft", title: "Usability test assistant",
			roles: []string{"investigation"}, skills: []string{"Figma", "Interviewing"}, hours: 4, weeks: 6, slots: 1, workMode: "onsite",
			applyBy: ptr(s.anchor.AddDate(0, 0, 30)), ack: true},
		need{id: id("000000000206"), typ: "informant", status: "draft", title: "First-year students", target: 12, minutes: 45, informantMode: "onsite"},
	)
	s.project(id("000000000104"), "library-seat-usage-survey-z7c3", rina, "Library seat usage survey",
		"Counting seat use across the library floors during exam weeks.", "Information Systems", domain.ProjectClosed,
		ptr(s.anchor.AddDate(0, 0, -317)), ptr(s.anchor.AddDate(0, 0, -236)), ptr(s.anchor.AddDate(0, 0, -330)),
		need{id: id("000000000207"), typ: "assistant", status: "closed", title: "Seat count assistant",
			roles: []string{"investigation"}, skills: []string{"Google Sheets"}, hours: 3, weeks: 10, slots: 2, workMode: "onsite",
			applyBy: ptr(s.anchor.AddDate(0, 0, -320)), ack: true},
		need{id: id("000000000208"), typ: "informant", status: "closed", title: "Library visitors", target: 40, minutes: 10, informantMode: "onsite"},
	)
	s.project(id("000000000105"), "low-cost-air-quality-sensors-for-campus-classrooms-h2w6", "019a0000-0000-7000-8000-000000000004",
		"Low-cost air quality sensors for campus classrooms",
		"Building and calibrating cheap CO2 and particle sensors for lecture rooms.", "Computer Science", domain.ProjectOpen,
		ptr(s.anchor.AddDate(0, 0, 7)), ptr(s.anchor.AddDate(0, 0, 49)), ptr(s.anchor.AddDate(0, 0, -10)),
		need{id: id("000000000209"), typ: "assistant", status: "open", title: "Hardware assistant",
			description: "Solder sensor boards and log readings twice a week.",
			roles:       []string{"resources", "investigation"}, skills: []string{"Arduino", "Soldering", "Python"},
			hours: 5, weeks: 6, slots: 1, workMode: "onsite", applyBy: ptr(s.anchor.AddDate(0, 0, 21)), ack: true},
	)
	s.project(id("000000000106"), "chatbot-for-academic-advising-faq-r9t4", "019a0000-0000-7000-8000-000000000009",
		"Chatbot for academic advising FAQ",
		"Answering common advising questions with a reviewed FAQ chatbot.", "Computer Science", domain.ProjectOpen,
		ptr(s.anchor.AddDate(0, 0, 3)), ptr(s.anchor.AddDate(0, 0, 59)), ptr(s.anchor.AddDate(0, 0, -12)),
		need{id: id("000000000210"), typ: "assistant", status: "open", title: "Writing assistant",
			description: "Draft and edit FAQ answers with the advising office.",
			roles:       []string{"writing_original_draft", "writing_review_editing"}, skills: []string{"Technical writing", "Copywriting"},
			hours: 4, weeks: 8, slots: 2, workMode: "remote", applyBy: ptr(s.anchor.AddDate(0, 0, 10)), ack: true, coauthor: "on the FAQ evaluation paper"},
	)
}

type application struct {
	id, student, status, motivation string
	submitted                       int
	shortlisted                     *int
	hours                           int
	days                            []string
	skills                          []string
	program                         string
}

func intp(n int) *int { return &n }

var needSkills = []string{"Survey design", "Python basics", "Google Sheets"}

func (s *seeder) applications() {
	apps := []application{
		{id: id("000000000301"), student: people[0].id, status: domain.AppShortlisted, submitted: -8, shortlisted: intp(-5), hours: 6, days: []string{"weekdays", "saturday"},
			motivation: "I commute from Depok every day, so I know the routes. Last semester I ran two campus surveys in Google Forms and cleaned the results in Python. I would like to lead the interviews and help keep the data tidy.",
			skills:     people[0].skills, program: people[0].program},
		{id: id("000000000302"), student: people[4].id, status: domain.AppShortlisted, submitted: -9, shortlisted: intp(-5), hours: 6, days: []string{"weekdays"},
			motivation: "I built a Python scraper for TransJakarta schedules and can help with GPS data.", skills: people[4].skills, program: people[4].program},
		{id: id("000000000303"), student: people[5].id, status: domain.AppSubmitted, submitted: -7, hours: 4, days: []string{"weekdays"},
			motivation: "Survey design is my favourite part of research methods class.", skills: people[5].skills, program: people[5].program},
		{id: id("000000000304"), student: people[6].id, status: domain.AppSubmitted, submitted: -6, hours: 5, days: []string{"saturday", "sunday"},
			motivation: "Available on weekends for interviews around Bekasi, and I can travel to the north routes.", skills: people[6].skills, program: people[6].program},
		{id: id("000000000305"), student: people[7].id, status: domain.AppSubmitted, submitted: -5, hours: 4, days: []string{"weekdays"},
			motivation: "I want research experience before my thesis, and transport is close to my topic.", skills: people[7].skills, program: people[7].program},
	}
	for _, a := range apps {
		submitted := s.day(a.submitted).Add(3 * time.Hour)
		var shortlisted *time.Time
		if a.shortlisted != nil {
			shortlisted = ptr(s.day(*a.shortlisted).Add(2 * time.Hour))
		}
		match := domain.MatchPercent(a.skills, a.program, needSkills, "Information Systems")
		s.exec(`
INSERT INTO applications (id, need_id, student_id, status, motivation, hours_per_week, available_from, preferred_days,
                          share_profile, match_percent, submitted_at, shortlisted_at, updated_at)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8, true, $9, $10::timestamptz, $11::timestamptz, COALESCE($11::timestamptz, $10::timestamptz))`,
			a.id, commutingNeed, a.student, a.status, a.motivation, a.hours, s.start, a.days, match, submitted, shortlisted)
	}
}

func (s *seeder) acceptNadia() {
	decided := s.day(-2).Add(4 * time.Hour)
	s.exec(`UPDATE applications SET status = 'accepted', decided_at = $2, updated_at = $2 WHERE id = $1`, id("000000000301"), decided)
	agreement, version := id("000000000401"), id("000000000501")
	s.exec(`
INSERT INTO agreements (id, code, application_id, project_id, owner_id, student_id, status, pending_version_no, created_at, updated_at)
VALUES ($1, 'PH-AGR-' || lpad(nextval('agreement_code_seq')::text, 4, '0'), $2, $3, $4, $5, 'draft', 1, $6, $6)`,
		agreement, id("000000000301"), commuting, rina, people[0].id, decided)
	s.exec(`
INSERT INTO agreement_versions (id, agreement_id, version_no, status, hours_per_week, start_date, end_date,
                                recognition_ack, recognition_coauthor, created_by, created_at)
VALUES ($1, $2, 1, 'draft', 8, $3, $4, true, 'if the data chapter is published', $5, $6)`,
		version, agreement, s.start, s.day(55), rina, decided)
	for _, role := range []string{"investigation", "data_curation", "visualization"} {
		s.exec(`INSERT INTO agreement_version_roles (version_id, credit_role, degree) VALUES ($1, $2, 'supporting')`, version, role)
	}
}

func (s *seeder) finalDay() {
	goal := id("000000000301")
	s.exec(`
INSERT INTO funding_goals (id, need_id, project_id, title, purpose, target_amount, open_until, status, created_at)
VALUES ($1, $2, $3, 'Transport for commuter interviews', 'Bus and KRL fares for 20 interviews in Bekasi and Depok.', 2500000, $4, 'open', $5)`,
		goal, commutingFunds, commuting, s.anchor.AddDate(0, 0, 30), s.anchor.AddDate(0, 0, -10))
	for i, p := range []struct {
		name, kind string
		amount     int64
	}{{"IS alumni 2019", "alumni", 500_000}, {"", "lab", 250_000}} {
		s.exec(`
INSERT INTO pledges (id, goal_id, amount, display_name, anonymous, supporter_type, message, created_at)
VALUES ($1, $2, $3, NULLIF($4, ''), $4 = '', $5, 'Good luck with the fieldwork.', $6)`,
			id(fmt.Sprintf("00000000031%d", i)), goal, p.amount, p.name, p.kind, s.anchor.AddDate(0, 0, -8+i*3))
	}
	session := id("000000000401")
	s.exec(`
INSERT INTO informant_sessions (id, need_id, project_id, slug, topic, place, is_online, starts_at, ends_at, slots, status,
                                consent_version, consent_why, consent_record, consent_retention, consent_rights, retain_until)
VALUES ($1, $2, $3, 'commuting-interviews-k7p2qa', 'How you travel to campus', 'Library discussion room 3', false, $4, $5, 20, 'open',
        'v1.2', 'We map how students travel to campus to improve shuttle routes and class times.',
        'Audio of the interview and written notes. No names in the notes.',
        'Audio is deleted after transcription; notes are kept until the thesis defence.',
        'You can stop at any time and withdraw with your private receipt link.', $6)`,
		session, id("000000000202"), commuting, s.anchor.AddDate(0, 0, 5).Add(2*time.Hour), s.anchor.AddDate(0, 0, 5).Add(2*time.Hour+45*time.Minute),
		s.anchor.AddDate(0, 6, 0))
	for i := 1; i <= 2; i++ {
		s.exec(`
INSERT INTO consents (id, session_id, project_id, code, consent_version, agreed_at, receipt_token_hash)
VALUES ($1, $2, $3, $4, 'v1.2', $5, sha256($6::bytea))`,
			id(fmt.Sprintf("00000000041%d", i)), session, commuting, fmt.Sprintf("INF-%02d", i), s.anchor.AddDate(0, 0, -3+i),
			fmt.Sprintf("seed-receipt-%d", i))
	}
}
