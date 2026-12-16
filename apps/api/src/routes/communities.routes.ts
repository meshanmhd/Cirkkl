import { Hono } from "hono";
import { ListCommunitiesInputSchema } from "@cirkkl/contracts";
import { OrgService } from "../services/org.service";

export function createCommunitiesRoutes(orgService: OrgService) {
  const router = new Hono();

  router.get("/", async (c) => {
    const query = c.req.query();
    const parsed = ListCommunitiesInputSchema.parse(query);
    const result = await orgService.listPublicCommunities(parsed);
    return c.json(result, 200);
  });

  return router;
}
