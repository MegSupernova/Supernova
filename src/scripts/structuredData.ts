import type { AboutRow } from "../data/about";
import type { Work } from "../data/works";

/** Quello che serve di un progetto: senza l'import delle immagini, così si prova anche da solo */
type Project = Pick<
  Work,
  "slug" | "title" | "short" | "intro" | "href" | "role" | "tech" | "text"
> & { image: { src: string }; soon?: true };

interface Source {
  /** indirizzo del sito, con la barra in fondo */
  site: string;
  person: { name: string; alias: string; jobs: string[] };
  description: string;
  skills: AboutRow[];
  profiles: { href: string }[];
  works: Project[];
}

const split = (rows: AboutRow[], by: string) => [
  ...new Set(rows.flatMap(({ detail }) => detail?.split(by) ?? [])),
];

/**
 * Chi è, il sito e i progetti usciti, in JSON-LD (schema.org) per motori di ricerca e assistenti. Solo
 * dati che si leggono anche nelle pagine. Gli `@id` sono gli stessi ovunque e non vanno cambiati: è da
 * lì che si capisce che è sempre la stessa persona.
 */
export function structuredData(from: Source) {
  const { site, person, description, works } = from;
  const me = `${site}#person`;
  const home = `${site}#website`;
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Person",
        "@id": me,
        name: person.name,
        alternateName: person.alias,
        url: site,
        jobTitle: person.jobs,
        description,
        knowsAbout: split(from.skills, ", "),
        sameAs: from.profiles.map(({ href }) => href),
      },
      {
        "@type": "WebSite",
        "@id": home,
        url: site,
        name: person.alias,
        description,
        inLanguage: "it",
        publisher: { "@id": me },
      },
      ...works
        .filter((work) => !work.soon)
        .map((work) => {
          const page = `${site}portfolio/${work.slug}/`;
          return {
            "@type": "CreativeWork",
            "@id": `${page}#project`,
            name: work.title,
            description: work.intro ?? work.text[0],
            url: page,
            // il progetto vero e proprio, sul suo sito
            sameAs: work.href,
            image: new URL(work.image.src, site).href,
            author: { "@id": me },
            creator: work.role && {
              "@type": "Role",
              roleName: work.role,
              creator: { "@id": me },
            },
            keywords: work.tech && split(work.tech, " & "),
          };
        }),
    ],
  };
}
