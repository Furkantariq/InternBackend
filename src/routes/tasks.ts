import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { requireAuth, type AuthedRequest } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { singleRouteParam } from "../utils/params.js";

const router = Router();

const createTaskSchema = z.object({
  title: z.string().min(1).max(500),
  dueDate: z.union([z.string().datetime(), z.null()]).optional(),
});
const updateTaskSchema = z.object({
  title: z.string().min(1).max(500),
  dueDate: z.union([z.string().datetime(), z.null()]).optional(),
});

router.use(requireAuth);

async function assertProjectOwned(userId: string, projectId: string) {
  return prisma.project.findFirst({
    where: { id: projectId, userId },
    select: { id: true },
  });
}

/** All tasks across the user's projects (for global task list) */
router.get("/tasks", async (req: AuthedRequest, res, next) => {
  try {
    const userId = req.userId!;
    const rows = await prisma.task.findMany({
      where: { project: { userId } },
      include: { project: { select: { id: true, title: true } } },
      orderBy: [{ isCompleted: "asc" }, { createdAt: "desc" }],
    });
    res.json({
      tasks: rows.map((t) => ({
        id: t.id,
        projectId: t.projectId,
        projectTitle: t.project.title,
        title: t.title,
        status: t.isCompleted ? "completed" : "pending",
        isCompleted: t.isCompleted,
        dueDate: t.dueDate?.toISOString() ?? null,
        createdAt: t.createdAt.toISOString(),
        updatedAt: t.updatedAt.toISOString(),
      })),
    });
  } catch (e) {
    next(e);
  }
});

router.get("/projects/:projectId/tasks", async (req: AuthedRequest, res, next) => {
  try {
    const userId = req.userId!;
    const projectId = singleRouteParam(req.params.projectId);
    if (!projectId) {
      res.status(400).json({ error: "BadRequest", message: "Missing project id" });
      return;
    }
    const project = await assertProjectOwned(userId, projectId);
    if (!project) {
      res.status(404).json({ error: "NotFound", message: "Project not found" });
      return;
    }
    const tasks = await prisma.task.findMany({
      where: { projectId },
      orderBy: [{ isCompleted: "asc" }, { createdAt: "desc" }],
    });
    res.json({
      tasks: tasks.map((t) => ({
        id: t.id,
        projectId: t.projectId,
        title: t.title,
        status: t.isCompleted ? "completed" : "pending",
        isCompleted: t.isCompleted,
        dueDate: t.dueDate?.toISOString() ?? null,
        createdAt: t.createdAt.toISOString(),
        updatedAt: t.updatedAt.toISOString(),
      })),
    });
  } catch (e) {
    next(e);
  }
});

router.post("/projects/:projectId/tasks", validateBody(createTaskSchema), async (req: AuthedRequest, res, next) => {
  try {
    const userId = req.userId!;
    const projectId = singleRouteParam(req.params.projectId);
    if (!projectId) {
      res.status(400).json({ error: "BadRequest", message: "Missing project id" });
      return;
    }
    const { title, dueDate } = req.body as z.infer<typeof createTaskSchema>;
    const project = await assertProjectOwned(userId, projectId);
    if (!project) {
      res.status(404).json({ error: "NotFound", message: "Project not found" });
      return;
    }
    const task = await prisma.task.create({
      data: {
        projectId,
        title: title.trim(),
        dueDate: dueDate ? new Date(dueDate) : null,
      },
    });
    res.status(201).json({
      task: {
        id: task.id,
        projectId: task.projectId,
        title: task.title,
        status: task.isCompleted ? "completed" : "pending",
        isCompleted: task.isCompleted,
        dueDate: task.dueDate?.toISOString() ?? null,
        createdAt: task.createdAt.toISOString(),
        updatedAt: task.updatedAt.toISOString(),
      },
    });
  } catch (e) {
    next(e);
  }
});

router.patch("/tasks/:taskId/toggle", async (req: AuthedRequest, res, next) => {
  try {
    const userId = req.userId!;
    const taskId = singleRouteParam(req.params.taskId);
    if (!taskId) {
      res.status(400).json({ error: "BadRequest", message: "Missing task id" });
      return;
    }
    const task = await prisma.task.findFirst({
      where: { id: taskId },
      include: { project: { select: { userId: true } } },
    });
    if (!task || task.project.userId !== userId) {
      res.status(404).json({ error: "NotFound", message: "Task not found" });
      return;
    }
    const updated = await prisma.task.update({
      where: { id: taskId },
      data: { isCompleted: !task.isCompleted },
    });
    res.json({
      task: {
        id: updated.id,
        projectId: updated.projectId,
        title: updated.title,
        status: updated.isCompleted ? "completed" : "pending",
        isCompleted: updated.isCompleted,
        dueDate: updated.dueDate?.toISOString() ?? null,
        createdAt: updated.createdAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString(),
      },
    });
  } catch (e) {
    next(e);
  }
});

router.patch("/tasks/:taskId", validateBody(updateTaskSchema), async (req: AuthedRequest, res, next) => {
  try {
    const userId = req.userId!;
    const taskId = singleRouteParam(req.params.taskId);
    if (!taskId) {
      res.status(400).json({ error: "BadRequest", message: "Missing task id" });
      return;
    }
    const task = await prisma.task.findFirst({
      where: { id: taskId },
      include: { project: { select: { userId: true } } },
    });
    if (!task || task.project.userId !== userId) {
      res.status(404).json({ error: "NotFound", message: "Task not found" });
      return;
    }

    const { title, dueDate } = req.body as z.infer<typeof updateTaskSchema>;
    const updated = await prisma.task.update({
      where: { id: taskId },
      data: {
        title: title.trim(),
        dueDate: dueDate ? new Date(dueDate) : null,
      },
    });

    res.json({
      task: {
        id: updated.id,
        projectId: updated.projectId,
        title: updated.title,
        status: updated.isCompleted ? "completed" : "pending",
        isCompleted: updated.isCompleted,
        dueDate: updated.dueDate?.toISOString() ?? null,
        createdAt: updated.createdAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString(),
      },
    });
  } catch (e) {
    next(e);
  }
});

router.delete("/tasks/:taskId", async (req: AuthedRequest, res, next) => {
  try {
    const userId = req.userId!;
    const taskId = singleRouteParam(req.params.taskId);
    if (!taskId) {
      res.status(400).json({ error: "BadRequest", message: "Missing task id" });
      return;
    }
    const task = await prisma.task.findFirst({
      where: { id: taskId },
      include: { project: { select: { userId: true } } },
    });
    if (!task || task.project.userId !== userId) {
      res.status(404).json({ error: "NotFound", message: "Task not found" });
      return;
    }
    await prisma.task.delete({ where: { id: taskId } });
    res.status(204).send();
  } catch (e) {
    next(e);
  }
});

export default router;
