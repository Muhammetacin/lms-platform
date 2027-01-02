import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

const eslintConfig = [
  ...nextVitals,
  ...nextTypescript,
  {
    // .claude: skills van derden, die passen we niet aan
    ignores: [".claude/**", ".next/**", "node_modules/**", "**/next-env.d.ts", "public/pdfjs/**", "website/.next/**", "website/out/**"],
  },
];

export default eslintConfig;
