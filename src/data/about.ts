/** Testi "sotto casa" (stanza ciao!), presi dal CV. Si modificano qui. */

export interface AboutRow {
  label: string;
  /** a destra: anni, evento */
  note?: string;
  /** sotto: ruolo e luogo, oppure le competenze dell'ambito */
  detail?: string;
}
export interface AboutList {
  title: string;
  rows: AboutRow[];
}

export const about = {
  title: "Ciao splendore!",
  name: "Mi chiamo Margherita, per gli amici Meg o Meg Supernova",
  subtitle: "Mi definisco una sunny nerd, fotografa e pizza lover",
  text: [
    "Sono una persona solare ed empatica. Amo conoscere gente nuova, dare tutto nelle cose che faccio perché sono certa che ogni pezzo di realtà ha un significato profondo e tutto c'entra con la mia vita",
    "Sviluppo di digital products, web applications e custom platforms, con un background consolidato nella progettazione e realizzazione di interfacce e digital experiences. Ho competenze di UX/UI Design, web accessibility, performance optimization, code quality e responsive design.",
    "Seguo tutte le fasi del development lifecycle, dall’analisi alla delivery, collaborando a stretto contatto con designer, backend developers e project managers.",
    "Sono interessata all’evoluzione delle tecnologie frontend e alle nuove possibilità offerte da AI-assisted development, creative coding, motion design, web animations, con l’obiettivo di realizzare prodotti digitali performanti e scalabili.",
  ],
};

/** Le due colonne a destra */
export const aboutColumns: AboutList[][] = [
  [
    {
      title: "Skill tecniche",
      rows: [
        {
          label: "Frontend Development",
          detail:
            "React, TypeScript, JavaScript, HTML, CSS / SCSS, REST API Integration, AI-Assisted Development",
        },
        {
          label: "Creative Development",
          detail: "GSAP, UX/UI Development, Web Interactions & Animations",
        },
        { label: "CMS & E-commerce", detail: "WordPress, WooCommerce" },
        { label: "Tools & Workflow", detail: "GitHub, Figma" },
        {
          label: "Performance & Leadership",
          detail: "Web Performance, Delivery Lead",
        },
      ],
    },
  ],
  [
    {
      title: "Esperienze",
      rows: [
        {
          label: "20Tab",
          note: "2025 — adesso",
          detail: "Front-End Developer, da remoto",
        },
        {
          label: "Jump Group",
          note: "2020 — 2025",
          detail: "CMS & Front-End Developer, Forlì",
        },
        {
          label: "Adrias Online",
          note: "2019 — 2020",
          detail: "Front-End Developer, Rimini",
        },
        {
          label: "M&B",
          note: "2015 — 2019",
          detail: "Web Designer, Bologna",
        },
        {
          label: "Collaborazioni",
          note: "2015 — 2019",
          detail: "Web Designer con Ginger Ale Visual e Marco Giuliani",
        },
      ],
    },
    {
      title: "Progetti",
      rows: [{ label: "Mentor She Tech", note: "2024" }],
    },
    {
      title: "Talk",
      rows: [
        {
          label: "Why emotional websites matter",
          note: "2019",
          detail: "Verona Frontend",
        },
        {
          label: "Emotional Web Design",
          note: "2018",
          detail: "Bologna Frontend",
        },
      ],
    },
  ],
];
