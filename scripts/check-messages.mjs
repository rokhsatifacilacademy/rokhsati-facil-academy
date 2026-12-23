import { readFile } from "node:fs/promises";
import path from "node:path";

const locales = ["ar", "es", "fr"];
const messagesDirectory = path.join(process.cwd(), "messages");

function flattenKeys(value, prefix = "") {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return [prefix];
  }

  return Object.entries(value).flatMap(([key, child]) =>
    flattenKeys(child, prefix ? `${prefix}.${key}` : key),
  );
}

const catalogs = Object.fromEntries(
  await Promise.all(
    locales.map(async (locale) => {
      const content = await readFile(path.join(messagesDirectory, `${locale}.json`), "utf8");
      return [locale, new Set(flattenKeys(JSON.parse(content)))];
    }),
  ),
);

let failed = false;

for (const locale of locales) {
  const otherLocales = locales.filter((candidate) => candidate !== locale);

  for (const otherLocale of otherLocales) {
    const missing = [...catalogs[otherLocale]].filter((key) => !catalogs[locale].has(key));

    if (missing.length > 0) {
      failed = true;
      console.error(`Missing keys in messages/${locale}.json (present in ${otherLocale}.json):`);
      for (const key of missing) console.error(`  - ${key}`);
    }
  }
}

if (failed) {
  process.exitCode = 1;
} else {
  console.log(`Message catalogs match: ${locales.join(", ")}.`);
}
