const { execSync } = require("child_process");

const name = process.argv[2];
if (!name) {
  console.error("❌ Please provide a migration name, e.g. npm run migration:generate InitSchema");
  process.exit(1);
}

try {
  const command = `npx typeorm-ts-node-commonjs migration:generate ./src/migrations/${name} -d ./typeorm.config.ts`;
  console.log(`🚀 Running: ${command}`);
  execSync(command, { stdio: "inherit" });
} catch (error) {
  console.error("❌ Migration generation failed:", error.message);
  process.exit(1);
}
