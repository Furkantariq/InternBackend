import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { requireAuth, type AuthedRequest } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { singleRouteParam } from "../utils/params.js";

const router = Router();

const createProjectSchema = z.object({
  title: z.string().min(1).max(200),
  description: z.string().max(5000).optional().default(""),
});

router.use(requireAuth);

router.get("/", async (req: AuthedRequest, res, next) => {
  try {
    const userId = req.userId!;
    const projects = await prisma.project.findMany({
      where: { userId },
      orderBy: { updatedAt: "desc" },
      include: {
        _count: { select: { tasks: true } },
      },
    });
    res.json({
      projects: projects.map((p) => ({
        id: p.id,
        title: p.title,
        description: p.description,
        taskCount: p._count.tasks,
        createdAt: p.createdAt.toISOString(),
        updatedAt: p.updatedAt.toISOString(),
      })),
    });
  } catch (e) {
    next(e);
  }
});

router.post("/", validateBody(createProjectSchema), async (req: AuthedRequest, res, next) => {
  try {
    const userId = req.userId!;
    const { title, description } = req.body as z.infer<typeof createProjectSchema>;
    const project = await prisma.project.create({
      data: { userId, title: title.trim(), description: description?.trim() ?? "" },
    });
    res.status(201).json({
      project: {
        id: project.id,
        title: project.title,
        description: project.description,
        createdAt: project.createdAt.toISOString(),
        updatedAt: project.updatedAt.toISOString(),
      },
    });
  } catch (e) {
    next(e);
  }
});

router.get("/:projectId", async (req: AuthedRequest, res, next) => {
  try {
    const userId = req.userId!;
    const projectId = singleRouteParam(req.params.projectId);
    if (!projectId) {
      res.status(400).json({ error: "BadRequest", message: "Missing project id" });
      return;
    }
    const project = await prisma.project.findFirst({
      where: { id: projectId, userId },
    });
    if (!project) {
      res.status(404).json({ error: "NotFound", message: "Project not found" });
      return;
    }
    res.json({
      project: {
        id: project.id,
        title: project.title,
        description: project.description,
        createdAt: project.createdAt.toISOString(),
        updatedAt: project.updatedAt.toISOString(),
      },
    });
  } catch (e) {
    next(e);
  }
});

router.delete("/:projectId", async (req: AuthedRequest, res, next) => {
  try {
    const userId = req.userId!;
    const projectId = singleRouteParam(req.params.projectId);
    if (!projectId) {
      res.status(400).json({ error: "BadRequest", message: "Missing project id" });
      return;
    }
    const existing = await prisma.project.findFirst({
      where: { id: projectId, userId },
    });
    if (!existing) {
      res.status(404).json({ error: "NotFound", message: "Project not found" });
      return;
    }
    await prisma.project.delete({ where: { id: projectId } });
    res.status(204).send();
  } catch (e) {
    next(e);
  }
});

export default router;
