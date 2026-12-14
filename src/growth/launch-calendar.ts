import fs from "node:fs";
import path from "node:path";

export interface ScheduledDrop {
  day: number;
  publishAtIso: string;
  assetKind: "long_form" | "short";
  episodeRef: string;
  seriesPlaylist: string;
  titleTemplate: string;
  relatedVideoTarget?: string;
}

export function build30DayLaunchCalendar(startDateIso: string): ScheduledDrop[] {
  const start = new Date(startDateIso);
  const drops: ScheduledDrop[] = [];

  const episodeTopics = [
    { ep: "ep01", series: "Everyday Science Mysteries", title: "Why Do Heavy Clouds Float in the Sky?" },
    { ep: "ep02", series: "Everyday Science Mysteries", title: "Why Is the Ocean Salty (And Rivers Are Not)?" },
    { ep: "ep03", series: "Space Mysteries", title: "Why Doesn't the Moon Fall Down onto Earth?" },
    { ep: "ep04", series: "Animal Superpowers", title: "How Do Geckos Walk Upside Down on Glass?" },
    { ep: "ep05", series: "Everyday Science Mysteries", title: "How Do Rainbows Appear After Rain?" },
    { ep: "ep06", series: "Space Mysteries", title: "Why Do Stars Twinkle Only at Night?" },
  ];

  // 6 Long-form episodes (every 5 days: Day 1, 6, 11, 16, 21, 26) at 14:00 UTC
  // 30 Daily Shorts (Days 1..30) at 16:30 UTC linking Related Video to the active week's Long-Form episode
  for (let day = 1; day <= 30; day++) {
    const activeEpIdx = Math.min(episodeTopics.length - 1, Math.floor((day - 1) / 5));
    const activeEp = episodeTopics[activeEpIdx];

    if ((day - 1) % 5 === 0) {
      const epDate = new Date(start.getTime() + (day - 1) * 86400_000);
      epDate.setUTCHours(14, 0, 0, 0);
      drops.push({
        day,
        publishAtIso: epDate.toISOString(),
        assetKind: "long_form",
        episodeRef: activeEp.ep,
        seriesPlaylist: activeEp.series,
        titleTemplate: `${activeEp.title} | Science Mystery for Kids`,
      });
    }

    const shortDate = new Date(start.getTime() + (day - 1) * 86400_000);
    shortDate.setUTCHours(16, 30, 0, 0);
    const shortNumInBatch = ((day - 1) % 5) + 1;
    drops.push({
      day,
      publishAtIso: shortDate.toISOString(),
      assetKind: "short",
      episodeRef: `${activeEp.ep}-short-0${shortNumInBatch}`,
      seriesPlaylist: activeEp.series,
      titleTemplate: `Curiosity Riddle #${day}: ${activeEp.title} #Shorts`,
      relatedVideoTarget: activeEp.ep,
    });
  }

  return drops;
}

export function writeLaunchCalendarArtifact(outPath: string, startDateIso = "2026-12-20T00:00:00Z"): string {
  const schedule = build30DayLaunchCalendar(startDateIso);
  const abs = path.resolve(outPath);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(
    abs,
    JSON.stringify(
      {
        channelConcept: "Professor Paws & The Curiosity Clues",
        madeForKidsDefault: true,
        complianceAuditReminder:
          "Unverified Google Cloud API projects lock videos.insert uploads to private until YouTube API Services Compliance Audit passes.",
        totalDrops: schedule.length,
        longFormCount: schedule.filter((s) => s.assetKind === "long_form").length,
        shortsCount: schedule.filter((s) => s.assetKind === "short").length,
        schedule,
      },
      null,
      2
    )
  );
  return abs;
}
