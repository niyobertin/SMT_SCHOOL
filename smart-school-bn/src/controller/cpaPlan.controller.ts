import { Request, Response, NextFunction } from "express";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

export const getCpaPlans = async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const plans = await prisma.cpaPlan.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: "asc" },
      select: {
        id: true,
        slug: true,
        name: true,
        description: true,
        price: true,
        currency: true,
        sortOrder: true,
        modules: true,
      },
    });
    res.status(200).json({ status: "success", data: plans });
  } catch (error) {
    next(error);
  }
};

export const getCpaPlanBySlug = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const plan = await prisma.cpaPlan.findFirst({
      where: {
        isActive: true,
        OR: [{ slug: req.params.slug }, { id: req.params.slug }],
      },
    });
    if (!plan) {
      res.status(404).json({ status: "error", message: "CPA plan not found" });
      return;
    }
    res.status(200).json({ status: "success", data: plan });
  } catch (error) {
    next(error);
  }
};
