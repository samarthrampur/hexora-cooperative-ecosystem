import { Response } from 'express';
import prisma from '../prisma/client';
import { AuthenticatedRequest } from '../middleware/auth';
import { resolveAuthorizedCooperativeId } from '../services/erpPermission.service';
import { recordAuditLog } from '../services/audit.service';

const getUserCooperativeId = async (userOrId: any): Promise<string> => {
  if (typeof userOrId === 'string') {
    const membership = await prisma.member.findFirst({
      where: { userId: userOrId, status: 'ACTIVE' },
      select: { cooperativeId: true },
    });
    if (membership) return membership.cooperativeId;
    throw new Error('Organization access denied: No active cooperative membership.');
  }
  return resolveAuthorizedCooperativeId(userOrId);
};

// 1. ERP Dashboard Overview
export const getERPDashboard = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getUserCooperativeId(req.user);

    const coop = await prisma.cooperative.findUnique({
      where: { id: coopId },
      include: {
        _count: {
          select: {
            members: true,
            tasks: true,
            meetings: true,
            financialRecords: true,
            documents: true,
          },
        },
      },
    });

    const activeMembersCount = await prisma.member.count({
      where: { cooperativeId: coopId, status: 'ACTIVE' },
    });

    const pendingTasksCount = await prisma.task.count({
      where: { cooperativeId: coopId, status: { in: ['PENDING', 'IN_PROGRESS'] } },
    });

    const todayDateStr = new Date().toISOString().split('T')[0];
    const todayAttendanceCount = await prisma.attendanceRecord.count({
      where: { cooperativeId: coopId, date: todayDateStr, status: 'PRESENT' },
    });

    const upcomingMeetings = await prisma.meeting.findMany({
      where: {
        cooperativeId: coopId,
        meetingDate: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
      },
      orderBy: { meetingDate: 'asc' },
      take: 3,
    });

    const recentFinancials = await prisma.financialRecord.findMany({
      where: { cooperativeId: coopId },
      orderBy: { transactionDate: 'desc' },
      take: 5,
    });

    const financialAggregate = await prisma.financialRecord.groupBy({
      by: ['type'],
      where: { cooperativeId: coopId },
      _sum: { amount: true },
    });

    let totalIncome = 0;
    let totalExpense = 0;
    financialAggregate.forEach((agg: any) => {
      if (agg.type === 'INCOME') totalIncome = agg._sum.amount || 0;
      if (agg.type === 'EXPENSE') totalExpense = agg._sum.amount || 0;
    });

    const recentTasks = await prisma.task.findMany({
      where: { cooperativeId: coopId },
      include: { assignedMember: { include: { user: { select: { fullName: true } } } } },
      orderBy: { createdAt: 'desc' },
      take: 5,
    });

    res.json({
      cooperative: coop,
      stats: {
        totalMembers: coop?._count.members || 0,
        activeMembers: activeMembersCount,
        pendingTasks: pendingTasksCount,
        todayAttendance: todayAttendanceCount,
        attendanceRate: activeMembersCount > 0 ? Math.round((todayAttendanceCount / activeMembersCount) * 100) : 0,
        totalIncome,
        totalExpense,
        netBalance: totalIncome - totalExpense,
      },
      upcomingMeetings,
      recentFinancials,
      recentTasks,
    });
  } catch (error: any) {
    console.error('getERPDashboard Error:', error);
    res.status(500).json({ error: error.message || 'Failed to fetch ERP dashboard.' });
  }
};

// 2. Member Directory
export const getMembers = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getUserCooperativeId(req.user.id);
    const search = req.query.search ? String(req.query.search) : undefined;
    const departmentId = req.query.departmentId ? String(req.query.departmentId) : undefined;
    const status = req.query.status ? String(req.query.status) : undefined;

    const where: any = { cooperativeId: coopId };
    if (status) where.status = status;
    if (departmentId) where.departmentId = departmentId;
    if (search) {
      where.OR = [
        { membershipId: { contains: search } },
        { designation: { contains: search } },
        { user: { fullName: { contains: search } } },
        { user: { email: { contains: search } } },
      ];
    }

    const members = await prisma.member.findMany({
      where,
      include: {
        user: { select: { id: true, fullName: true, email: true, phone: true, avatarUrl: true } },
        department: true,
      },
      orderBy: { joinDate: 'desc' },
    });

    res.json(members);
  } catch (error: any) {
    res.status(500).json({ error: 'Failed to fetch member directory.' });
  }
};

// 3. Add Member
export const createMember = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getUserCooperativeId(req.user.id);
    const { fullName, email, phone, designation, departmentId } = req.body;

    let user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
    if (!user) {
      const defaultPasswordHash = await import('bcryptjs').then((b) => b.hash('Coop@123', 10));
      user = await prisma.user.create({
        data: {
          fullName,
          email: email.toLowerCase(),
          passwordHash: defaultPasswordHash,
          phone: phone || null,
          intendedRole: 'COOPERATIVE_MEMBER',
          activeWorkspace: 'ERP',
        },
      });

      const memberRole = await prisma.role.findFirst({ where: { name: 'COOPERATIVE_MEMBER' } });
      if (memberRole) {
        await prisma.userRole.create({ data: { userId: user.id, roleId: memberRole.id } });
      }
      await prisma.workspaceAccess.createMany({
        data: [
          { userId: user.id, workspace: 'ERP' },
          { userId: user.id, workspace: 'LMS' },
        ],
      });
    }

    const count = await prisma.member.count({ where: { cooperativeId: coopId } });
    const membershipId = `MEM-${String(count + 1).padStart(3, '0')}`;

    const member = await prisma.member.create({
      data: {
        cooperativeId: coopId,
        userId: user.id,
        membershipId,
        designation: designation || 'Active Member',
        departmentId: departmentId || null,
      },
      include: {
        user: { select: { fullName: true, email: true, phone: true } },
        department: true,
      },
    });

    res.status(201).json(member);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to add member.' });
  }
};

// 4. Org Structure / Departments
export const getDepartments = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getUserCooperativeId(req.user.id);
    const departments = await prisma.department.findMany({
      where: { cooperativeId: coopId },
      include: {
        _count: { select: { members: true } },
      },
    });
    res.json(departments);
  } catch (error: any) {
    res.status(500).json({ error: 'Failed to fetch departments.' });
  }
};

// 5. Tasks Management
export const getTasks = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getUserCooperativeId(req.user.id);
    const status = req.query.status ? String(req.query.status) : undefined;
    const priority = req.query.priority ? String(req.query.priority) : undefined;

    const where: any = { cooperativeId: coopId };
    if (status) where.status = status;
    if (priority) where.priority = priority;

    const tasks = await prisma.task.findMany({
      where,
      include: {
        assignedMember: {
          include: {
            user: { select: { fullName: true, email: true } },
          },
        },
        createdByUser: { select: { fullName: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json(tasks);
  } catch (error: any) {
    res.status(500).json({ error: 'Failed to fetch tasks.' });
  }
};

export const createTask = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getUserCooperativeId(req.user.id);
    const { title, description, priority, assignedToMemberId, dueDate } = req.body;

    const task = await prisma.task.create({
      data: {
        cooperativeId: coopId,
        title,
        description: description || null,
        priority: priority || 'MEDIUM',
        assignedToMemberId: assignedToMemberId || null,
        createdByUserId: req.user.id,
        dueDate: dueDate ? new Date(dueDate) : null,
      },
      include: {
        assignedMember: { include: { user: { select: { fullName: true } } } },
      },
    });

    res.status(201).json(task);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to create task.' });
  }
};

export const updateTaskStatus = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getUserCooperativeId(req.user);
    const taskId = String(req.params.taskId);
    const { status } = req.body;

    const existing = await prisma.task.findFirst({ where: { id: taskId, cooperativeId: coopId } });
    if (!existing) {
      res.status(404).json({ error: 'Task not found in your cooperative.' });
      return;
    }

    const updated = await prisma.task.update({
      where: { id: taskId },
      data: {
        status,
        completedAt: status === 'COMPLETED' ? new Date() : null,
      },
    });

    await recordAuditLog({
      userId: req.user.id,
      cooperativeId: updated.cooperativeId,
      module: 'PROJECTS_TASKS',
      action: status,
      entity: 'Task',
      recordId: taskId,
      details: `Updated task "${updated.title}" status to ${status}`,
      ipAddress: req.ip,
    });

    res.json(updated);
  } catch (error: any) {
    res.status(500).json({ error: 'Failed to update task status.' });
  }
};

// 6. Attendance Management
export const getAttendance = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getUserCooperativeId(req.user.id);
    const targetDate = req.query.date ? String(req.query.date) : new Date().toISOString().split('T')[0];

    const records = await prisma.attendanceRecord.findMany({
      where: { cooperativeId: coopId, date: targetDate },
      include: {
        member: {
          include: {
            user: { select: { fullName: true, email: true } },
            department: true,
          },
        },
      },
      orderBy: { checkInTime: 'asc' },
    });

    res.json({ date: targetDate, records });
  } catch (error: any) {
    res.status(500).json({ error: 'Failed to fetch attendance records.' });
  }
};

export const markAttendance = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getUserCooperativeId(req.user.id);
    const { memberId, status, notes } = req.body;
    const dateStr = new Date().toISOString().split('T')[0];

    const record = await prisma.attendanceRecord.upsert({
      where: {
        cooperativeId_memberId_date: {
          cooperativeId: coopId,
          memberId: String(memberId),
          date: dateStr,
        },
      },
      create: {
        cooperativeId: coopId,
        memberId: String(memberId),
        date: dateStr,
        status: status || 'PRESENT',
        checkInTime: new Date(),
        verificationMethod: 'MANUAL',
        notes: notes || null,
      },
      update: {
        status: status || 'PRESENT',
        notes: notes || null,
      },
      include: {
        member: { include: { user: { select: { fullName: true } } } },
      },
    });

    res.json(record);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to record attendance.' });
  }
};

// 7. Meeting Management & Minutes
export const getMeetings = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getUserCooperativeId(req.user.id);
    const meetings = await prisma.meeting.findMany({
      where: { cooperativeId: coopId },
      include: { minutes: true },
      orderBy: { meetingDate: 'desc' },
    });
    res.json(meetings);
  } catch (error: any) {
    res.status(500).json({ error: 'Failed to fetch meetings.' });
  }
};

export const createMeeting = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getUserCooperativeId(req.user.id);
    const { title, description, agenda, meetingDate, locationOrLink } = req.body;

    const meeting = await prisma.meeting.create({
      data: {
        cooperativeId: coopId,
        title,
        description: description || null,
        agenda: agenda || null,
        meetingDate: new Date(meetingDate),
        locationOrLink: locationOrLink || 'Cooperative Headquarters Conference Room',
      },
    });

    res.status(201).json(meeting);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to schedule meeting.' });
  }
};

export const saveMeetingMinutes = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const meetingId = String(req.params.meetingId);
    const { minutesContent, actionItems, decisions, attendanceCount } = req.body;

    const minutes = await prisma.meetingMinutes.upsert({
      where: { meetingId },
      create: {
        meetingId,
        minutesContent,
        actionItemsJson: JSON.stringify(actionItems || []),
        decisionsJson: JSON.stringify(decisions || []),
        attendanceCount: Number(attendanceCount) || 0,
      },
      update: {
        minutesContent,
        actionItemsJson: JSON.stringify(actionItems || []),
        decisionsJson: JSON.stringify(decisions || []),
        attendanceCount: Number(attendanceCount) || 0,
      },
    });

    await prisma.meeting.update({
      where: { id: meetingId },
      data: { status: 'CONCLUDED' },
    });

    res.json(minutes);
  } catch (error: any) {
    res.status(500).json({ error: 'Failed to record meeting minutes.' });
  }
};

// 8. Financial Records
export const getFinancialRecords = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getUserCooperativeId(req.user.id);
    const records = await prisma.financialRecord.findMany({
      where: { cooperativeId: coopId },
      include: { recordedByUser: { select: { fullName: true } } },
      orderBy: { transactionDate: 'desc' },
    });
    res.json(records);
  } catch (error: any) {
    res.status(500).json({ error: 'Failed to fetch financial records.' });
  }
};

export const createFinancialRecord = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getUserCooperativeId(req.user.id);
    const { type, category, amount, description, referenceNumber } = req.body;

    const record = await prisma.financialRecord.create({
      data: {
        cooperativeId: coopId,
        type,
        category,
        amount: Number(amount),
        description,
        referenceNumber: referenceNumber || null,
        recordedByUserId: req.user.id,
      },
      include: { recordedByUser: { select: { fullName: true } } },
    });

    res.status(201).json(record);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to create financial transaction.' });
  }
};

// 9. Document Management
export const getDocuments = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getUserCooperativeId(req.user.id);
    const documents = await prisma.document.findMany({
      where: { cooperativeId: coopId },
      include: { uploadedByUser: { select: { fullName: true } } },
      orderBy: { createdAt: 'desc' },
    });
    res.json(documents);
  } catch (error: any) {
    res.status(500).json({ error: 'Failed to fetch documents.' });
  }
};

// 10. Assign Training to Member
export const assignTrainingToMember = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getUserCooperativeId(req.user.id);
    const { memberId, courseId, dueDate } = req.body;

    const member = await prisma.member.findUnique({
      where: { id: String(memberId) },
      include: { user: true },
    });

    const course = await prisma.course.findUnique({ where: { id: String(courseId) } });

    if (!member || !course) {
      res.status(404).json({ error: 'Member or Course not found.' });
      return;
    }

    const assignment = await prisma.cooperativeTrainingAssignment.upsert({
      where: {
        cooperativeId_memberId_courseId: {
          cooperativeId: coopId,
          memberId: String(memberId),
          courseId: String(courseId),
        },
      },
      create: {
        cooperativeId: coopId,
        memberId: String(memberId),
        courseId: String(courseId),
        assignedByUserId: req.user.id,
        dueDate: dueDate ? new Date(dueDate) : null,
      },
      update: {
        dueDate: dueDate ? new Date(dueDate) : null,
      },
    });

    await prisma.courseEnrollment.upsert({
      where: { userId_courseId: { userId: member.userId, courseId: String(courseId) } },
      create: {
        userId: member.userId,
        courseId: String(courseId),
        progressPercent: 0,
      },
      update: {},
    });

    await prisma.notification.create({
      data: {
        userId: member.userId,
        title: 'New Cooperative Training Directive',
        message: `Your Cooperative Administrator has assigned you the course "${course.title}". Start upskilling now!`,
        type: 'INFO',
        link: `/lms/course/${course.slug}`,
      },
    });

    res.status(201).json({
      message: `Course "${course.title}" successfully assigned to member ${member.user.fullName}.`,
      assignment,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to assign training.' });
  }
};

// Helper: Calculate standard reducing-balance monthly EMI
const calculateMonthlyEmi = (principal: number, annualRate: number, tenureMonths: number): number => {
  const monthlyRate = annualRate / 12 / 100;
  if (monthlyRate <= 0) return Math.round(principal / tenureMonths);
  const factor = Math.pow(1 + monthlyRate, tenureMonths);
  return Math.round((principal * monthlyRate * factor) / (factor - 1));
};

// 14. Role-Specific Cooperative Member Overview (Phase 5 & Phase 6)
export const getMemberERPOverview = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user.id;
    const coopId = await getUserCooperativeId(userId);

    let member = await prisma.member.findFirst({
      where: { userId, cooperativeId: coopId },
      include: {
        cooperative: {
          select: {
            id: true,
            name: true,
            registrationNumber: true,
            type: true,
            city: true,
            state: true,
          },
        },
        department: true,
      },
    });

    if (!member) {
      const count = await prisma.member.count({ where: { cooperativeId: coopId } });
      member = await prisma.member.create({
        data: {
          cooperativeId: coopId,
          userId,
          membershipId: `MEM-${String(count + 1).padStart(3, '0')}-${Date.now().toString().slice(-3)}`,
          designation: 'Cooperative Member',
          status: 'ACTIVE',
          shareCapital: 10000,
          savingsBalance: 25000,
        },
        include: {
          cooperative: {
            select: {
              id: true,
              name: true,
              registrationNumber: true,
              type: true,
              city: true,
              state: true,
            },
          },
          department: true,
        },
      });
    }

    // Ensure baseline ledger entry exists for realism on first visit
    const existingLedgerCount = await prisma.memberLedgerEntry.count({
      where: { memberId: member.id },
    });
    if (existingLedgerCount === 0) {
      await prisma.memberLedgerEntry.createMany({
        data: [
          {
            cooperativeId: coopId,
            memberId: member.id,
            type: 'SHARE_DEPOSIT',
            amount: member.shareCapital,
            balanceAfter: member.shareCapital,
            description: 'Initial cooperative share capital allotment',
            referenceNumber: `SHR-${member.membershipId}`,
          },
          {
            cooperativeId: coopId,
            memberId: member.id,
            type: 'SAVINGS_DEPOSIT',
            amount: member.savingsBalance,
            balanceAfter: member.savingsBalance,
            description: 'Opening thrift & cooperative savings deposit',
            referenceNumber: `SAV-${member.membershipId}`,
          },
        ],
      });
    }

    // Ensure at least one realistic sample loan exists for demo member if zero loans in coop
    const coopLoansCount = await prisma.cooperativeLoan.count({ where: { cooperativeId: coopId } });
    if (coopLoansCount === 0) {
      const principal = 50000;
      const rate = 8.5;
      const tenure = 12;
      const emi = calculateMonthlyEmi(principal, rate, tenure);
      await prisma.cooperativeLoan.create({
        data: {
          cooperativeId: coopId,
          memberId: member.id,
          purpose: 'Drip Irrigation & Soil Sensor Kit',
          principalAmount: principal,
          interestRate: rate,
          tenureMonths: tenure,
          monthlyEmi: emi,
          outstandingBalance: 37500,
          nextEmiDate: new Date(Date.now() + 12 * 24 * 60 * 60 * 1000),
          status: 'APPROVED',
          reviewedAt: new Date(Date.now() - 45 * 24 * 60 * 60 * 1000),
        },
      });
    }

    const [loans, ledgerEntries, myTasks, myTrainingAssignments, announcements] = await Promise.all([
      prisma.cooperativeLoan.findMany({
        where: { memberId: member.id },
        orderBy: { appliedAt: 'desc' },
      }),
      prisma.memberLedgerEntry.findMany({
        where: { memberId: member.id },
        orderBy: { recordedAt: 'desc' },
        take: 15,
      }),
      prisma.task.findMany({
        where: { cooperativeId: coopId, assignedToMemberId: member.id },
        orderBy: { createdAt: 'desc' },
        take: 5,
      }),
      prisma.cooperativeTrainingAssignment.findMany({
        where: { memberId: member.id },
        include: {
          course: { select: { id: true, title: true, slug: true, durationHours: true } },
        },
        orderBy: { assignedAt: 'desc' },
      }),
      prisma.meeting.findMany({
        where: { cooperativeId: coopId },
        orderBy: { meetingDate: 'asc' },
        take: 3,
      }),
    ]);

    const activeLoan =
      loans.find((l: any) => l.status === 'APPROVED' && l.outstandingBalance > 0) || null;

    res.json({
      member,
      financials: {
        shareCapital: member.shareCapital,
        savingsBalance: member.savingsBalance,
        activeLoanOutstanding: activeLoan ? activeLoan.outstandingBalance : 0,
        nextEmiAmount: activeLoan ? activeLoan.monthlyEmi : 0,
        nextEmiDate: activeLoan ? activeLoan.nextEmiDate : null,
      },
      loans,
      ledgerEntries,
      myTasks,
      myTrainingAssignments,
      announcements,
    });
  } catch (error: any) {
    console.error('getMemberERPOverview Error:', error);
    res.status(500).json({ error: error.message || 'Failed to fetch member ERP overview.' });
  }
};

// 15. Member Loan Application (Phase 6)
export const applyForLoan = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user.id;
    const { purpose, principalAmount, tenureMonths } = req.body;

    const amount = Number(principalAmount);
    const tenure = Number(tenureMonths) || 12;

    if (!purpose || !String(purpose).trim()) {
      res.status(400).json({ error: 'Loan purpose is required.' });
      return;
    }
    if (!Number.isFinite(amount) || amount < 1000 || amount > 1000000) {
      res.status(400).json({ error: 'Loan amount must be between ₹1,000 and ₹10,00,000.' });
      return;
    }
    if (!Number.isFinite(tenure) || tenure < 3 || tenure > 60) {
      res.status(400).json({ error: 'Loan tenure must be between 3 and 60 months.' });
      return;
    }

    const coopId = await getUserCooperativeId(userId);
    const member = await prisma.member.findFirst({
      where: { userId, cooperativeId: coopId },
    });

    if (!member) {
      res.status(404).json({ error: 'Cooperative membership record not found.' });
      return;
    }

    const interestRate = 8.5;
    const monthlyEmi = calculateMonthlyEmi(amount, interestRate, tenure);

    const loan = await prisma.cooperativeLoan.create({
      data: {
        cooperativeId: coopId,
        memberId: member.id,
        purpose: String(purpose).trim(),
        principalAmount: amount,
        interestRate,
        tenureMonths: tenure,
        monthlyEmi,
        outstandingBalance: amount,
        status: 'PENDING',
      },
    });

    res.status(201).json(loan);
  } catch (error: any) {
    console.error('applyForLoan Error:', error);
    res.status(500).json({ error: 'Failed to submit loan application.' });
  }
};

// 16. Member Savings / Share Capital Transaction (Phase 6)
export const recordMemberSavingsTransaction = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user.id;
    const { type, amount, description } = req.body as {
      type?: 'SAVINGS_DEPOSIT' | 'SAVINGS_WITHDRAWAL' | 'SHARE_DEPOSIT';
      amount?: number;
      description?: string;
    };

    const numAmount = Number(amount);
    if (!type || !['SAVINGS_DEPOSIT', 'SAVINGS_WITHDRAWAL', 'SHARE_DEPOSIT'].includes(type)) {
      res.status(400).json({ error: 'Invalid transaction type.' });
      return;
    }
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      res.status(400).json({ error: 'Amount must be greater than zero.' });
      return;
    }

    const coopId = await getUserCooperativeId(userId);
    const member = await prisma.member.findFirst({
      where: { userId, cooperativeId: coopId },
    });

    if (!member) {
      res.status(404).json({ error: 'Cooperative membership record not found.' });
      return;
    }

    if (type === 'SAVINGS_WITHDRAWAL' && member.savingsBalance < numAmount) {
      res.status(400).json({ error: 'Insufficient savings balance for this withdrawal.' });
      return;
    }

    const result = await prisma.$transaction(async (tx) => {
      let balanceAfter = member.savingsBalance;
      if (type === 'SAVINGS_DEPOSIT') {
        balanceAfter = member.savingsBalance + numAmount;
        await tx.member.update({
          where: { id: member.id },
          data: { savingsBalance: balanceAfter },
        });
      } else if (type === 'SAVINGS_WITHDRAWAL') {
        balanceAfter = member.savingsBalance - numAmount;
        await tx.member.update({
          where: { id: member.id },
          data: { savingsBalance: balanceAfter },
        });
      } else {
        balanceAfter = member.shareCapital + numAmount;
        await tx.member.update({
          where: { id: member.id },
          data: { shareCapital: balanceAfter },
        });
      }

      const entry = await tx.memberLedgerEntry.create({
        data: {
          cooperativeId: coopId,
          memberId: member.id,
          type,
          amount: numAmount,
          balanceAfter,
          description:
            description?.trim() ||
            (type === 'SHARE_DEPOSIT'
              ? 'Member share capital contribution'
              : type === 'SAVINGS_DEPOSIT'
              ? 'Member savings deposit'
              : 'Member savings withdrawal'),
          referenceNumber: `TXN-${Date.now().toString().slice(-6)}`,
        },
      });

      return entry;
    });

    res.status(201).json(result);
  } catch (error: any) {
    console.error('recordMemberSavingsTransaction Error:', error);
    res.status(500).json({ error: 'Failed to record member transaction.' });
  }
};

// 17. Role-Specific Cooperative Admin Overview (Phase 5)
export const getAdminERPOverview = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getUserCooperativeId(req.user);

    const [
      coop,
      members,
      pendingLoans,
      allLoans,
      pendingTasksCount,
      financialAggregate,
      recentFinancials,
      recentMeetings,
    ] = await Promise.all([
      prisma.cooperative.findUnique({ where: { id: coopId } }),
      prisma.member.findMany({
        where: { cooperativeId: coopId },
        include: {
          user: { select: { id: true, fullName: true, email: true, phone: true } },
          department: true,
        },
        orderBy: { joinDate: 'desc' },
      }),
      prisma.cooperativeLoan.findMany({
        where: { cooperativeId: coopId, status: 'PENDING' },
        include: {
          member: {
            include: {
              user: { select: { fullName: true, email: true } },
            },
          },
        },
        orderBy: { appliedAt: 'desc' },
      }),
      prisma.cooperativeLoan.findMany({
        where: { cooperativeId: coopId },
        include: {
          member: {
            include: {
              user: { select: { fullName: true } },
            },
          },
        },
        orderBy: { appliedAt: 'desc' },
        take: 100,
      }),
      prisma.task.count({
        where: { cooperativeId: coopId, status: { in: ['PENDING', 'IN_PROGRESS'] } },
      }),
      prisma.financialRecord.groupBy({
        by: ['type'],
        where: { cooperativeId: coopId },
        _sum: { amount: true },
      }),
      prisma.financialRecord.findMany({
        where: { cooperativeId: coopId },
        orderBy: { transactionDate: 'desc' },
        take: 8,
      }),
      prisma.meeting.findMany({
        where: { cooperativeId: coopId },
        orderBy: { meetingDate: 'desc' },
        take: 4,
      }),
    ]);

    const activeMembers = members.filter((m: any) => m.status === 'ACTIVE');
    const pendingMembers = members.filter((m: any) => m.status === 'PENDING');

    const totalShareCapital = members.reduce((sum: number, m: any) => sum + (m.shareCapital || 0), 0);
    const totalSavingsDeposits = members.reduce((sum: number, m: any) => sum + (m.savingsBalance || 0), 0);
    const activeLoanPortfolio = allLoans
      .filter((l: any) => l.status === 'APPROVED')
      .reduce((sum: number, l: any) => sum + (l.outstandingBalance || 0), 0);

    const loanBreakdown = {
      PENDING: {
        count: allLoans.filter((l: any) => l.status === 'PENDING').length,
        amount: allLoans
          .filter((l: any) => l.status === 'PENDING')
          .reduce((s: number, l: any) => s + (l.principalAmount || 0), 0),
      },
      APPROVED: {
        count: allLoans.filter((l: any) => l.status === 'APPROVED').length,
        amount: allLoans
          .filter((l: any) => l.status === 'APPROVED')
          .reduce((s: number, l: any) => s + (l.principalAmount || 0), 0),
      },
      REJECTED: {
        count: allLoans.filter((l: any) => l.status === 'REJECTED').length,
        amount: allLoans
          .filter((l: any) => l.status === 'REJECTED')
          .reduce((s: number, l: any) => s + (l.principalAmount || 0), 0),
      },
    };

    let totalIncome = 0;
    let totalExpense = 0;
    financialAggregate.forEach((agg: any) => {
      if (agg.type === 'INCOME') totalIncome = agg._sum.amount || 0;
      if (agg.type === 'EXPENSE') totalExpense = agg._sum.amount || 0;
    });

    const todayDateStr = new Date().toISOString().split('T')[0];
    const todayAttendance = await prisma.attendanceRecord.count({
      where: { cooperativeId: coopId, date: todayDateStr, status: 'PRESENT' },
    });

    res.json({
      cooperative: coop,
      stats: {
        totalMembers: members.length,
        activeMembers: activeMembers.length,
        pendingMembersCount: pendingMembers.length,
        pendingLoansCount: pendingLoans.length,
        pendingTasks: pendingTasksCount,
        todayAttendance,
        attendanceRate:
          activeMembers.length > 0 ? Math.round((todayAttendance / activeMembers.length) * 100) : 0,
        totalIncome,
        totalExpense,
        netBalance: totalIncome - totalExpense,
        totalShareCapital,
        totalSavingsDeposits,
        activeLoanPortfolio,
      },
      pendingLoans,
      recentLoans: allLoans,
      loanBreakdown,
      pendingMembers,
      recentFinancials,
      recentMeetings,
    });
  } catch (error: any) {
    console.error('getAdminERPOverview Error:', error);
    res.status(500).json({ error: error.message || 'Failed to fetch admin ERP overview.' });
  }
};

// 18. Admin Review Loan Application (Approve / Reject) (Phase 6)
export const reviewLoanApplication = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const loanId = String(req.params.loanId);
    const { status, reviewNotes } = req.body as {
      status?: 'APPROVED' | 'REJECTED';
      reviewNotes?: string;
    };

    if (!status || !['APPROVED', 'REJECTED'].includes(status)) {
      res.status(400).json({ error: 'Status must be APPROVED or REJECTED.' });
      return;
    }

    const loan = await prisma.cooperativeLoan.findUnique({
      where: { id: loanId },
      include: { member: true },
    });

    if (!loan) {
      res.status(404).json({ error: 'Loan application not found.' });
      return;
    }

    const coopId = await getUserCooperativeId(req.user);
    if (loan.cooperativeId !== coopId) {
      res.status(403).json({ error: 'Forbidden: Cross-organization loan review is not permitted.' });
      return;
    }

    if (loan.status !== 'PENDING') {
      res.status(400).json({ error: `Loan application is already ${loan.status}.` });
      return;
    }

    const now = new Date();
    const nextEmiDate = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    const updatedLoan = await prisma.$transaction(async (tx) => {
      const updated = await tx.cooperativeLoan.update({
        where: { id: loanId },
        data: {
          status,
          reviewedByUserId: req.user.id,
          reviewNotes: reviewNotes?.trim() || null,
          reviewedAt: now,
          nextEmiDate: status === 'APPROVED' ? nextEmiDate : null,
        },
      });

      if (status === 'APPROVED') {
        await tx.memberLedgerEntry.create({
          data: {
            cooperativeId: loan.cooperativeId,
            memberId: loan.memberId,
            type: 'LOAN_DISBURSEMENT',
            amount: loan.principalAmount,
            balanceAfter: loan.member.savingsBalance,
            description: `Loan disbursed: ${loan.purpose}`,
            referenceNumber: `LN-${loan.id.slice(0, 6).toUpperCase()}`,
          },
        });

        await tx.financialRecord.create({
          data: {
            cooperativeId: loan.cooperativeId,
            type: 'EXPENSE',
            category: 'OPERATIONS',
            amount: loan.principalAmount,
            description: `Member loan disbursement (${loan.member.membershipId}): ${loan.purpose}`,
            referenceNumber: `LN-${loan.id.slice(0, 6).toUpperCase()}`,
            recordedByUserId: req.user.id,
          },
        });
      }

      await tx.notification.create({
        data: {
          userId: loan.member.userId,
          title: `Loan Application ${status}`,
          message:
            status === 'APPROVED'
              ? `Your loan request of ₹${loan.principalAmount.toLocaleString('en-IN')} for "${loan.purpose}" has been approved.`
              : `Your loan request for "${loan.purpose}" was declined.`,
          type: status === 'APPROVED' ? 'SUCCESS' : 'WARNING',
          link: '/erp/dashboard',
        },
      });

      return updated;
    });

    await recordAuditLog({
      userId: req.user.id,
      cooperativeId: loan.cooperativeId,
      module: 'COOPERATIVE_GOVERNANCE',
      action: status,
      entity: 'CooperativeLoan',
      recordId: loanId,
      details: `${status} loan for ${loan.member.membershipId} (₹${loan.principalAmount})`,
      reason: reviewNotes,
      ipAddress: req.ip,
    });

    res.json(updatedLoan);
  } catch (error: any) {
    console.error('reviewLoanApplication Error:', error);
    res.status(500).json({ error: 'Failed to review loan application.' });
  }
};

// 19. Admin Review Member Status (Approve / Suspend) (Phase 6)
export const reviewMemberStatus = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getUserCooperativeId(req.user);
    const memberId = String(req.params.memberId);
    const { status } = req.body as { status?: 'ACTIVE' | 'SUSPENDED' };

    if (!status || !['ACTIVE', 'SUSPENDED'].includes(status)) {
      res.status(400).json({ error: 'Status must be ACTIVE or SUSPENDED.' });
      return;
    }

    const existing = await prisma.member.findFirst({ where: { id: memberId, cooperativeId: coopId } });
    if (!existing) {
      res.status(404).json({ error: 'Member not found in your cooperative.' });
      return;
    }

    const updated = await prisma.member.update({
      where: { id: memberId },
      data: { status },
      include: { user: { select: { id: true, fullName: true, email: true } } },
    });

    try {
      await prisma.notification.create({
        data: {
          userId: updated.user.id,
          title: `Membership Status: ${status}`,
          message:
            status === 'ACTIVE'
              ? 'Your cooperative membership has been approved and is now active.'
              : 'Your cooperative membership status has been updated to SUSPENDED.',
          type: status === 'ACTIVE' ? 'SUCCESS' : 'WARNING',
          link: '/erp/dashboard',
        },
      });
    } catch (notifErr) {
      console.warn('Non-blocking member status notification failed:', notifErr);
    }

    await recordAuditLog({
      userId: req.user.id,
      cooperativeId: updated.cooperativeId,
      module: 'COOPERATIVE_GOVERNANCE',
      action: status,
      entity: 'Member',
      recordId: memberId,
      details: `Updated member ${updated.membershipId} status to ${status}`,
      ipAddress: req.ip,
    });

    res.json(updated);
  } catch (error: any) {
    console.error('reviewMemberStatus Error:', error);
    res.status(500).json({ error: 'Failed to update member status.' });
  }
};
