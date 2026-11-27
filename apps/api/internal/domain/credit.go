package domain

type CreditRole struct {
	Key        string
	Label      string
	Definition string
}

var CreditRoles = []CreditRole{
	{"conceptualization", "Conceptualization", "Ideas; formulating research goals and aims."},
	{"data_curation", "Data curation", "Managing, cleaning and maintaining research data."},
	{"formal_analysis", "Formal analysis", "Applying statistical or computational techniques to data."},
	{"funding_acquisition", "Funding acquisition", "Securing the financial support for the project."},
	{"investigation", "Investigation", "Conducting the research, collecting data or evidence."},
	{"methodology", "Methodology", "Designing the methods and models."},
	{"project_administration", "Project administration", "Managing and coordinating research activity."},
	{"resources", "Resources", "Providing materials, instruments, samples or tools."},
	{"software", "Software", "Programming and developing software or code."},
	{"supervision", "Supervision", "Oversight and mentorship of the research."},
	{"validation", "Validation", "Verifying that results are reproducible."},
	{"visualization", "Visualization", "Preparing figures and visual presentation of data."},
	{"writing_original_draft", "Writing: original draft", "Writing the first draft of the work."},
	{"writing_review_editing", "Writing: review & editing", "Critical review, commentary and revision."},
}

func CreditRoleIndex(key string) int {
	for i, r := range CreditRoles {
		if r.Key == key {
			return i
		}
	}
	return -1
}
