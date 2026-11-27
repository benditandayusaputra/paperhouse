"use client";

import { CalendarPlus, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useT } from "@/i18n/i18n";
import { googleCalendarUrl, icsFile, type CalendarEvent } from "@/lib/calendar";

export function AddToCalendar({ event }: { event: CalendarEvent }) {
  const t = useT();
  const download = () => {
    const url = URL.createObjectURL(new Blob([icsFile(event)], { type: "text/calendar" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${event.uid}.ics`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="secondary" size="sm" onClick={download}>
        <CalendarPlus aria-hidden size={20} strokeWidth={1.75} />
        {t("Add to calendar")}
      </Button>
      <Button asChild variant="tertiary" size="sm">
        <a href={googleCalendarUrl(event)} target="_blank" rel="noreferrer">
          <ExternalLink aria-hidden size={16} strokeWidth={1.75} />
          {t("Google Calendar")}
        </a>
      </Button>
    </div>
  );
}
