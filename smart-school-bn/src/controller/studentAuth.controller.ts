import { Request, Response, NextFunction } from "express";
import { PrismaClient } from "@prisma/client";
import { studentAuthService } from "../services/studentAuth.service";

const prisma = new PrismaClient();
import { logger } from "../utils/logger";

export const studentAuthController = {
  async login(req: Request, res: Response, next: NextFunction) {
    try {
      const { schoolCode, studentId, password } = req.body;

      if (!schoolCode || !studentId) {
        return res.status(400).json({
          status: "error",
          message: "schoolCode and studentId are required",
        });
      }

      const result = await studentAuthService.login(
        schoolCode,
        studentId,
        password
      );

      if ("error" in result) {
        return res.status(401).json({
          status: "error",
          message: result.error,
        });
      }

      return res.status(200).json({
        status: "success",
        message: "Student login successful",
        data: result,
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      logger.error("Student login error", error);
      next(error);
    }
  },

  async getProfile(req: Request, res: Response, next: NextFunction) {
    try {
      const studentId = req.studentId;

      const profile = await studentAuthService.getStudentProfile(studentId);

      if (!profile) {
        return res.status(404).json({
          status: "error",
          message: "Student not found",
        });
      }

      return res.status(200).json({
        status: "success",
        message: "Profile retrieved successfully",
        data: profile,
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      logger.error("Get student profile error", error);
      next(error);
    }
  },

  async getAssignedCourses(req: Request, res: Response, next: NextFunction) {
    try {
      const studentId = req.studentId;
      const profile = await studentAuthService.getStudentProfile(studentId);

      if (!profile) {
        return res.status(404).json({
          status: "error",
          message: "Student not found",
        });
      }

      const courses = await Promise.all(
        (profile.assignedCourses || []).map(async (course: any) => {
          const [total, completed, last] = await Promise.all([
            prisma.lesson.count({ where: { courseId: course.id, isPublished: true } }),
            prisma.studentProgress.count({
              where: { studentId: profile.id, isCompleted: true, lesson: { courseId: course.id } },
            }),
            prisma.studentProgress.findFirst({
              where: { studentId: profile.id, lesson: { courseId: course.id } },
              orderBy: { lastAccessed: "desc" },
            }),
          ]);
          const percent = total === 0 ? 0 : Math.round((completed / total) * 100);
          return {
            ...course,
            progress: percent,
            completedLessons: completed,
            totalLessons: total,
            remainingLessons: Math.max(total - completed, 0),
            lastAccessed: last?.lastAccessed || null,
          };
        })
      );

      return res.status(200).json({
        status: "success",
        data: courses,
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      next(error);
    }
  },

  async refreshToken(req: Request, res: Response, next: NextFunction) {
    try {
      const student = req.student;

      if (!student) {
        return res.status(401).json({
          status: "error",
          message: "Unauthorized",
        });
      }

      const newToken = studentAuthService.generateStudentToken({
        actorType: "STUDENT",
        studentId: student.studentId,
        schoolId: student.schoolId,
        firstName: student.firstName,
        lastName: student.lastName,
      });

      return res.status(200).json({
        status: "success",
        message: "Token refreshed",
        data: {
          token: newToken,
          expiresIn: "24h",
        },
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      logger.error("Token refresh error", error);
      next(error);
    }
  },

  async getResults(req: Request, res: Response, next: NextFunction) {
    try {
      const studentId = req.studentId;
      const results = await studentAuthService.getStudentResults(studentId);
      return res.status(200).json({
        status: "success",
        data: results,
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      logger.error("Student results error", error);
      next(error);
    }
  },
};
