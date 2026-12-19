import { Hono } from "hono";
import { ListCommunitiesInputSchema, ListMyCommunitiesInputSchema } from "@cirkkl/contracts";
import { OrgService } from "../services/org.service";
import { requireUser } from "./middleware/auth";

export function createCommunitiesRoutes(orgService: OrgService) {
  const router = new Hono();

  router.get("/", async (c) => {
    const caller = c.get("caller");
    const query = c.req.query();
    const parsed = ListCommunitiesInputSchema.parse(query);
    const result = await orgService.listPublicCommunities(parsed, caller);
    return c.json(result, 200);
  });

  router.get("/mine", requireUser(), async (c) => {
    const caller = c.get("caller");
    const query = c.req.query();
    const parsed = ListMyCommunitiesInputSchema.parse(query);
    const result = await orgService.listMyCommunities(parsed, caller);
    return c.json(result, 200);
  });

  router.get("/:id", async (c) => {
    const caller = c.get("caller");
    const id = c.req.param("id")!;
    const result = await orgService.getCommunityDetail(id, caller);
    return c.json(result, 200);
  });

  router.post("/:id/join", requireUser(), async (c) => {
    const caller = c.get("caller");
    const id = c.req.param("id")!;
    const result = await orgService.joinCommunity(id, caller);
    return c.json(result, 200);
  });

  router.delete("/:id/join", requireUser(), async (c) => {
    const caller = c.get("caller");
    const id = c.req.param("id")!;
    const result = await orgService.leaveCommunity(id, caller);
    return c.json(result, 200);
  });

  return router;
}
