import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const COMPONENTS_DIR = join(import.meta.dirname, "../components");

const getComponentTemplate = (name) => `---
import "./${name}.scss";
import type { ${name}Props } from "./${name}.ts";

export interface Props extends ${name}Props {}

const props: Props = Astro.props;
---

<div class="${name}"> 
  <slot />
</div>

<script>
  import { setupClient${name} } from "./${name}.client";

  setupClient${name}();
</script>
`;

const getScssTemplate = (name) => `.${name} {

}
`;

const getTsTemplate = (name) => `
export interface ${name}Props {
  title?: string;
}

`;

const getTsClientTemplate = (name) => `
export function setupClient${name}() {}
`;

const fail = (message) => {
  console.error(`❌ Errore: ${message}`);
  process.exit(1);
};

const createComponent = (name) => {
  if (!name) fail("devi specificare il nome del componente!");
  // il nome diventa una cartella e una funzione
  if (!/^[A-Z][A-Za-z0-9]*$/.test(name))
    fail(`"${name}" non va bene: serve un nome come "MioComponente"`);

  const dir = join(COMPONENTS_DIR, name);
  if (existsSync(dir)) fail(`il componente "${name}" esiste già!`);

  mkdirSync(dir);
  const write = (suffix, content) =>
    writeFileSync(join(dir, `${name}${suffix}`), content);
  write(".astro", getComponentTemplate(name));
  write(".scss", getScssTemplate(name));
  write(".ts", getTsTemplate(name));
  write(".client.ts", getTsClientTemplate(name));
  console.log(`✅ Componente "${name}" creato in src/components/${name}`);
};

// npm run create:component NomeComponente
createComponent(process.argv[2]);
