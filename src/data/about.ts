/** Testi "sotto casa" (stanza ciao!), presi dal CV. Si modificano qui. */

export interface AboutRow {
  /** senza, resta un elenco semplice di `detail` */
  label?: string;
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
  subtitle: "Sunny nerd, creative developer, fotografa e pizza lover",
  text: [
    "Sono solare ed empatica, amo conoscere gente nuova, donare tutta me stessa nelle cose che faccio, voglio una vita piena e non mi accontento di ciò che non è all'altezza di quel che desidero.",
    "Sono certa che uno sguardo amorevole incontrato durante la giornata possa fare del bene e possa cambiare me e chi ho intorno!",
    "Per questo nel lavoro non sottovaluto niente, sopratutto i rapporti con colleghi e clienti, per me valgono molto più del fatturato.",

    "Nel concreto sviluppo di digital products, web applications e custom platforms, con un background consolidato nella progettazione e realizzazione di interfacce e digital experiences. Ho competenze di UX/UI Design, web accessibility, performance optimization, code quality e responsive design.",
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
          label: "AI-assisted Development",
          detail: "AI-assisted Coding, AI Output Review, Workflow Optimization",
        },
        {
          label: "UX & Quality",
          detail:
            "Web Accessibility, Responsive Design, Web Performance, Code Quality",
        },
        {
          label: "Leadership & Collaboration",
          detail:
            "Delivery Lead, Technical Collaboration, Code Review, Mentoring",
        },
        {
          label: "Creative Development",
          detail:
            "Figma, GSAP, Lenis, Creative Coding, Motion Design, Interactive Experiences",
        },
        {
          label: "Frontend Development",
          detail:
            "React, TypeScript, JavaScript, HTML, CSS / SCSS, REST API Integration, Testing",
        },
        { label: "CMS & E-commerce", detail: "WordPress, WooCommerce" },
        { label: "Tools", detail: "GitHub, Figma" },
      ],
    },
  ],
  [
    {
      title: "Soft skill",
      rows: [
        { detail: "Creative Thinking & Problem Solving" },
        { detail: "Analytical Thinking" },
        { detail: "Cross-functional Collaboration" },
        { detail: "Technical Leadership" },
        { detail: "Mentoring & Knowledge Sharing" },
        { detail: "Adaptability & Continuous Learning" },
      ],
    },
    // {
    //   title: "Esperienze",
    //   rows: [
    //     {
    //       label: "20Tab",
    //       note: "2025 — adesso",
    //       detail: "Front-End Developer, da remoto",
    //     },
    //     {
    //       label: "Jump Group",
    //       note: "2020 — 2025",
    //       detail: "CMS & Front-End Developer, Forlì",
    //     },
    //     {
    //       label: "Adrias Online",
    //       note: "2019 — 2020",
    //       detail: "Front-End Developer, Rimini",
    //     },
    //     {
    //       label: "M&B",
    //       note: "2015 — 2019",
    //       detail: "Web Designer, Bologna",
    //     },
    //     {
    //       label: "Collaborazioni",
    //       note: "2015 — 2019",
    //       detail: "Web Designer con Ginger Ale Visual e Marco Giuliani",
    //     },
    //   ],
    // },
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
