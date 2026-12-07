import { SitecoreClient } from "@sitecore-content-sdk/nextjs/client";
import config from "../../sitecore.config";

export const sitecoreClient = new SitecoreClient({
  ...config,
});
