import { Request, Response, NextFunction } from "express";
import { logger } from "../utils/logger";
import { PrismaClient } from "@prisma/client";
import { v4 as uuidv4 } from "uuid";
import { uploadBufferToCloudinary } from "../config/cloudinary";
import { logActivity } from "../helper/activitylogs";
import {
  asStringArray,
  isFreeCourse,
  normalizeCourseType,
  parseBool,
  parsePrice,
} from "../helper/courseAccess";
const prisma = new PrismaClient();

const COURSE_LEVELS = ["BEGINNER", "INTERMEDIATE", "ADVANCED", "EXPERT"];

function buildCourseWhere(req: Request) {
  const query = ((req.query.q as string) || "").trim();
  const categoryId = ((req.query.categoryId as string) || "").trim();
  const scope = (req.query.scope as string) || "";
  const role = (req.user as any)?.role as string | undefined;
  const isManager = role === "SUPER_ADMIN" || role === "ADMIN" || role === "INSTRUCTOR";
  const manage = scope === "manage" && isManager;
  const and: any[] = [];

  if (!manage) {
    and.push({ status: "PUBLISHED", isPublished: true });
    const schoolIds =
      (req.user as any)?.schoolStaff?.map((staff: any) => staff.schoolId).filter(Boolean) || [];
    and.push({
      OR: [
        { schoolId: null },
        ...(schoolIds.length ? [{ schoolId: { in: schoolIds } }] : []),
      ],
    });
  } else if (role === "INSTRUCTOR") {
    const schoolIds =
      (req.user as any)?.schoolStaff?.map((staff: any) => staff.schoolId).filter(Boolean) || [];
    and.push({
      OR: [
        { schoolId: null },
        { instructorId: (req.user as any)?.id },
        ...(schoolIds.length ? [{ schoolId: { in: schoolIds } }] : []),
      ],
    });
  }

  if (req.query.certification === "true") {
    and.push({ isCertificationCourse: true });
  }

  if (categoryId && categoryId !== "undefined" && categoryId !== "null") {
    and.push({ categoryId });
  }

  if (query) {
    const or: any[] = [
      { title: { contains: query, mode: "insensitive" } },
      { description: { contains: query, mode: "insensitive" } },
      { shortDescription: { contains: query, mode: "insensitive" } },
      { category: { name: { contains: query, mode: "insensitive" } } },
      { levels: { some: { title: { contains: query, mode: "insensitive" } } } },
    ];
    const level = query.toUpperCase().replace(/\s+/g, "_");
    if (COURSE_LEVELS.includes(level)) {
      or.push({ level });
    }
    and.push({ OR: or });
  }

  return and.length ? { AND: and } : {};
}

async function recomputeCourseProgress(userId: string, courseId: string) {
  const [total, completed, last] = await Promise.all([
    prisma.lesson.count({ where: { courseId, isPublished: true } }),
    prisma.userProgress.count({
      where: { userId, isCompleted: true, lesson: { courseId, isPublished: true } },
    }),
    prisma.userProgress.findFirst({
      where: { userId, lesson: { courseId } },
      orderBy: { lastAccessed: "desc" },
    }),
  ]);
  const percent = total === 0 ? 0 : Math.round((completed / total) * 100);
  await prisma.enrollment.updateMany({
    where: { userId, courseId },
    data: { progress: percent },
  });
  return {
    percent,
    completedLessons: completed,
    totalLessons: total,
    remainingLessons: Math.max(total - completed, 0),
    lastAccessed: last?.lastAccessed || null,
  };
}

export const createCourse = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const courseData = req.body;
    const userId = (req.user as any)?.id;
    const categoryId = req.params.categoryId;
    const files = req.files as { [fieldname: string]: Express.Multer.File[] };

    const category = await prisma.category.findUnique({
      where: { id: categoryId },
    });
    if (!category) {
      res.status(404).json({
        status: "error",
        message: "Category not found",
      });
      return;
    }
    const existingCourse = await prisma.course.findUnique({
      where: { slug: courseData.title.toLowerCase().replace(/\s/g, "-") },
    });
    if (existingCourse) {
      res.status(409).json({
        status: "error",
        message: "Course already exists",
      });
      return;
    }
    let thumbnail: string | undefined;
    const thumbnailFile = files?.thumbnail?.[0];
    if (thumbnailFile) {
      thumbnail = await uploadBufferToCloudinary(
        thumbnailFile.buffer,
        thumbnailFile.mimetype,
        thumbnailFile.originalname
      );
    }
    const type = normalizeCourseType(courseData.type);
    const status = courseData.status === "PUBLISHED" || courseData.status === "ARCHIVED"
      ? courseData.status
      : "DRAFT";
    const published = status === "PUBLISHED";
    const certification = parseBool(courseData.isCertificationCourse);
    const schoolId = (req.user as any)?.schoolStaff?.[0]?.schoolId || courseData.schoolId;
    const course = await prisma.course.create({
      data: {
        id: uuidv4(),
        title: courseData.title,
        description: courseData.description,
        shortDescription: courseData.shortDescription,
        language: courseData.language || "en",
        level: courseData.level || "BEGINNER",
        slug: courseData.title.toLowerCase().replace(/\s/g, "-"),
        instructor: { connect: { id: userId } },
        category: { connect: { id: categoryId } },
        ...(thumbnail && { thumbnail }),
        status,
        isPublished: published,
        publishedAt: published ? new Date() : null,
        isFeatured: parseBool(courseData.isFeatured),
        type,
        price: type === "free" ? 0 : parsePrice(courseData.price),
        isCertificationCourse: certification,
        hasLevels: parseBool(courseData.hasLevels),
        enforceSequentialLevels: courseData.enforceSequentialLevels === undefined
          ? true
          : parseBool(courseData.enforceSequentialLevels),
        tags: asStringArray(courseData.tags),
        requirements: asStringArray(courseData.requirements),
        objectives: asStringArray(courseData.objectives),
        school: schoolId ? { connect: { id: schoolId } } : undefined,
      },
      include: {
        instructor: true,
        category: true,
      },
    });
    logger.info("Course created successfully", { courseId: course.id });
    logActivity(userId, "COURSE_CREATED", `Course created: ${course.title}`, req.ip || "");
    if (published) {
      logActivity(userId, "COURSE_PUBLISHED", `Course published: ${course.title}`, req.ip || "");
    }
    if (certification) {
      logActivity(userId, "CERTIFICATION_ENABLED", `Certification enabled: ${course.title}`, req.ip || "");
    }
    res.status(201).json({
      status: "success",
      message: "Course created successfully",
      data: course,
    });
  } catch (error) {
    next(error);
  }
};
export const getCouses = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = Math.min(parseInt(req.query.limit as string) || 10, 1000);
    const startIndex = (page - 1) * limit;
    const userId = (req.user as any)?.id;
    const where = buildCourseWhere(req);
    const courses = await prisma.course.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        instructor: {
          select: {
            id: true,
            username: true,
            avatar: true,
            role: true,
            firstName: true,
            lastName: true,
            email: true,
            phoneNumber: true,
          },
        },
        category: true,
        lessons: { select: { id: true } },
        ...(userId
          ? {
            enrollments: {
              where: { userId },
              select: {
                id: true,
                userId: true,
                courseId: true,
                status: true,
                progress: true,
              },
            },
          }
          : {}),
        tests: { select: { id: true } },
      },
      take: limit,
      skip: startIndex,
      where,
    });
    const total = await prisma.course.count({ where });
    const totalPages = Math.ceil(total / limit);
    res.status(200).json({
      status: "success",
      message: "Courses retrieved successfully",
      data: {
        courses,
        pagination: {
          page,
          limit,
          total,
          totalPages,
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getCourseById = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const id = req.params.id;
    const userId = (req.user as any)?.id;
    const course = await prisma.course.findUnique({
      where: { id },
      include: {
        instructor: {
          select: {
            id: true,
            username: true,
            avatar: true,
            role: true,
            firstName: true,
            lastName: true,
            email: true,
            phoneNumber: true,
          },
        },
        category: true,
        lessons: true,
        ...(userId
          ? {
            enrollments: {
              where: { userId },
              select: {
                id: true,
                userId: true,
                courseId: true,
                status: true,
              },
            },
          }
          : {}),
        tests: true,
      },
    });
    if (!course) {
      res.status(404).json({
        status: "error",
        message: "Course not found",
      });
      return;
    }

    // Check school access if course is school-scoped
    if (course.schoolId) {
      const userSchoolIds = (req.user as any)?.schoolStaff?.map((ss: any) => ss.schoolId) || [];
      const isAdmin = (req.user as any)?.role === 'SUPER_ADMIN' || (req.user as any)?.role === 'ADMIN';

      if (!isAdmin && !userSchoolIds.includes(course.schoolId)) {
        res.status(403).json({
          status: "error",
          message: "Access denied. You do not have access to this course's school.",
        });
        return;
      }
    }

    res.status(200).json({
      status: "success",
      message: "Course retrieved successfully",
      data: course,
    });
  } catch (error) {
    next(error);
  }
};

export const getCourseByCategory = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const categoryId = req.params.categoryId;
    const page = parseInt(req.query.page as string) || 1;
    const limit = Math.min(parseInt(req.query.limit as string) || 10, 1000);
    const startIndex = (page - 1) * limit;
    const scopedWhere = {
      AND: [buildCourseWhere(req), { categoryId }],
    };
    const courses = await prisma.course.findMany({
      where: scopedWhere,
      take: limit,
      skip: startIndex,
      include: {
        instructor: {
          select: {
            id: true,
            username: true,
            avatar: true,
            role: true,
            firstName: true,
            lastName: true,
            email: true,
            phoneNumber: true,
          },
        },
        category: true,
        lessons: true,
        enrollments: true,
        tests: true,
      },
    });
    const total = await prisma.course.count({ where: scopedWhere });
    const totalPages = Math.ceil(total / limit);
    if (!courses) {
      res.status(404).json({
        status: "error",
        message: "Courses not found",
      });
      return;
    }
    res.status(200).json({
      status: "success",
      message: "Courses retrieved successfully",
      data: {
        courses,
        pagination: {
          page,
          limit,
          total,
          totalPages,
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

export const updateCourse = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const id = req.params.id;
    const courseData = req.body;
    const files = req.files as { [fieldname: string]: Express.Multer.File[] };
    const course = await prisma.course.findUnique({
      where: { id },
    });
    if (!course) {
      res.status(404).json({
        status: "error",
        message: "Course not found",
      });
      return;
    }
    let thumbnail: string | undefined;
    const thumbnailFile = files?.thumbnail?.[0];
    if (thumbnailFile) {
      thumbnail = await uploadBufferToCloudinary(
        thumbnailFile.buffer,
        thumbnailFile.mimetype,
        thumbnailFile.originalname
      );
    }

    const { schoolId, hasLevels, enforceSequentialLevels, isCertificationCourse, price, type, status, title, description, shortDescription, language, level, isFeatured } = courseData;
    const nextStatus = status || course.status;
    const published = nextStatus === "PUBLISHED";
    const nextType = type !== undefined ? normalizeCourseType(type) : normalizeCourseType(course.type);
    const certification = isCertificationCourse !== undefined
      ? parseBool(isCertificationCourse)
      : course.isCertificationCourse;
    const updatedCourse = await prisma.course.update({
      where: { id },
      data: {
        ...(title !== undefined && { title }),
        ...(description !== undefined && { description }),
        ...(shortDescription !== undefined && { shortDescription }),
        ...(language !== undefined && { language }),
        ...(level !== undefined && { level }),
        ...(status !== undefined && { status: nextStatus }),
        isPublished: published,
        ...(published && !course.publishedAt && { publishedAt: new Date() }),
        ...(!published && { publishedAt: null }),
        isFeatured: isFeatured !== undefined ? parseBool(isFeatured) : course.isFeatured,
        type: nextType,
        price: nextType === "free" ? 0 : (price !== undefined ? parsePrice(price) : course.price),
        isCertificationCourse: certification,
        ...(hasLevels !== undefined && { hasLevels: parseBool(hasLevels) }),
        ...(enforceSequentialLevels !== undefined && {
          enforceSequentialLevels: parseBool(enforceSequentialLevels),
        }),
        ...(thumbnail && { thumbnail }),
        school: schoolId ? { connect: { id: schoolId } } : undefined,
      },
    });
    const editorId = (req.user as any)?.id;
    if (editorId) {
      logActivity(editorId, "COURSE_UPDATED", `Course updated: ${updatedCourse.title}`, req.ip || "");
      if (published && !course.isPublished) {
        logActivity(editorId, "COURSE_PUBLISHED", `Course published: ${updatedCourse.title}`, req.ip || "");
      }
      if (certification && !course.isCertificationCourse) {
        logActivity(editorId, "CERTIFICATION_ENABLED", `Certification enabled: ${updatedCourse.title}`, req.ip || "");
      }
    }

    res.status(200).json({
      status: "success",
      message: "Course updated successfully",
      data: updatedCourse,
    });
  } catch (error) {
    next(error);
  }
};

export const deleteCourse = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const id = req.params.id;
    const course = await prisma.course.findUnique({
      where: { id },
    });
    if (!course) {
      res.status(404).json({
        status: "error",
        message: "Course not found",
      });
      return;
    }
    await prisma.course.delete({
      where: { id },
    });
    logger.info("Course deleted successfully", { courseId: id });
    const editorId = (req.user as any)?.id;
    if (editorId) {
      logActivity(editorId, "COURSE_DELETED", `Course deleted: ${course.title}`, req.ip || "");
    }
    res.status(200).json({
      status: "success",
      message: "Course deleted successfully",
    });
  } catch (error) {
    next(error);
  }
};

export const enrollInCourse = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const userId = (req.user as any)?.id;
    const role = (req.user as any)?.role;
    if (!userId) {
      res.status(401).json({ status: "error", message: "Unauthorized" });
      return;
    }
    if (role !== "STUDENT" && role !== "USER") {
      res.status(403).json({ status: "error", message: "Only students can enroll in courses" });
      return;
    }

    const course = await prisma.course.findUnique({ where: { id: req.params.id } });
    if (!course || course.status !== "PUBLISHED" || !course.isPublished) {
      res.status(404).json({ status: "error", message: "Course not found" });
      return;
    }

    if (!isFreeCourse(course)) {
      const paid = await prisma.payment.findFirst({
        where: {
          userId,
          status: "COMPLETED",
          courses: { some: { courseId: course.id } },
        },
      });
      if (!paid) {
        res.status(402).json({
          status: "error",
          message: "Payment required",
          data: { pricingType: "paid", price: course.price, courseId: course.id },
        });
        return;
      }
    }

    const schoolStudentId = (req as any).studentId as string | undefined;
    const isSchoolStudent = Boolean(schoolStudentId) && !(req.user as any)?.email;
    if (isSchoolStudent) {
      const enrollment = await prisma.studentEnrollment.upsert({
        where: { studentId_courseId: { studentId: schoolStudentId!, courseId: course.id } },
        update: {},
        create: { studentId: schoolStudentId!, courseId: course.id, progress: 0 },
      });
      res.status(200).json({
        status: "success",
        message: isFreeCourse(course) ? "Enrolled. You can start learning now." : "Enrollment active",
        data: enrollment,
      });
      return;
    }

    const enrollment = await prisma.enrollment.upsert({
      where: { userId_courseId: { userId, courseId: course.id } },
      update: { status: "ACTIVE", enrollementPeriod: isFreeCourse(course) ? 3650 : 30 },
      create: {
        userId,
        courseId: course.id,
        status: "ACTIVE",
        enrollementPeriod: isFreeCourse(course) ? 3650 : 30,
        progress: 0,
      },
    });
    logActivity(userId, "ENROLLMENT_CREATED", `Enrolled in ${course.title}`, req.ip || "");
    res.status(200).json({
      status: "success",
      message: isFreeCourse(course) ? "Enrolled. You can start learning now." : "Enrollment active",
      data: enrollment,
    });
  } catch (error) {
    next(error);
  }
};

export const getCourseProgress = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const userId = (req.user as any)?.id;
    const studentId = (req as any).studentId as string | undefined;
    const course = await prisma.course.findUnique({
      where: { id: req.params.id },
      select: { id: true, title: true, status: true, isPublished: true },
    });
    if (!course || (course.status !== "PUBLISHED" && (req.user as any)?.role === "STUDENT")) {
      res.status(404).json({ status: "error", message: "Course not found" });
      return;
    }

    if (studentId && !(req.user as any)?.email) {
      const total = await prisma.lesson.count({ where: { courseId: course.id, isPublished: true } });
      const completed = await prisma.studentProgress.count({
        where: { studentId, isCompleted: true, lesson: { courseId: course.id } },
      });
      const last = await prisma.studentProgress.findFirst({
        where: { studentId, lesson: { courseId: course.id } },
        orderBy: { lastAccessed: "desc" },
      });
      const percent = total === 0 ? 0 : Math.round((completed / total) * 100);
      res.status(200).json({
        status: "success",
        data: {
          courseId: course.id,
          title: course.title,
          percent,
          completedLessons: completed,
          totalLessons: total,
          remainingLessons: Math.max(total - completed, 0),
          lastAccessed: last?.lastAccessed || null,
        },
      });
      return;
    }

    if (!userId) {
      res.status(401).json({ status: "error", message: "Unauthorized" });
      return;
    }

    const progress = await recomputeCourseProgress(userId, course.id);
    res.status(200).json({
      status: "success",
      data: { courseId: course.id, title: course.title, ...progress },
    });
  } catch (error) {
    next(error);
  }
};
