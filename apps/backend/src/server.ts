import { boot } from "./boot.js";
import { env } from "./env.js";

boot()
  .then((app) => app.listen(env.PORT, () => console.log(`BOOKVERSE API on http://localhost:${env.PORT}`)))
  .catch((error) => {
    console.error("Failed to start BOOKVERSE:", error);
    process.exit(1);
  });
