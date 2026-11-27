package domain

type Actor struct {
	UserID    string
	SessionID string
	Caps      Capabilities
}

func CapabilitiesFrom(list []string) Capabilities {
	var c Capabilities
	for _, cap := range list {
		switch cap {
		case CapStudent:
			c.Student = true
		case CapOwner:
			c.Owner = true
		case CapAdmin:
			c.Admin = true
		}
	}
	return c
}
