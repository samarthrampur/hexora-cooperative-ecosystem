import { Response } from 'express';
import prisma from '../prisma/client';
import { AuthenticatedRequest } from '../middleware/auth';
import {
  AdvisorWorkspace,
  SupportedLang,
  callGeminiAdvisor,
  generateDataBackedResponse,
  hydrateRoleContext,
} from '../services/aiAdvisor.service';

export const handleAIChat = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const rawMessage = req.body?.message ?? req.body?.prompt ?? '';
    const userMessage = String(rawMessage).trim();

    if (!userMessage) {
      res.status(400).json({ error: 'Message cannot be empty.' });
      return;
    }

    if (userMessage.length > 2000) {
      res.status(400).json({ error: 'Message exceeds maximum length of 2,000 characters.' });
      return;
    }

    const rawLang = String(req.body?.language || 'en').toLowerCase().split('-')[0];
    const language: SupportedLang = rawLang === 'kn' || rawLang === 'hi' ? rawLang : 'en';

    const rawWorkspace = String(req.body?.workspace || req.user?.activeWorkspace || 'GENERAL').toUpperCase();
    const workspace: AdvisorWorkspace = ['LMS', 'ERP', 'EMPLOYMENT', 'GENERAL'].includes(rawWorkspace)
      ? (rawWorkspace as AdvisorWorkspace)
      : 'GENERAL';

    const userId = req.user.id;
    const role =
      req.user.intendedRole ||
      req.user.userRoles?.[0]?.role?.name ||
      'LEARNER';

    const snapshot = await hydrateRoleContext(userId, role, workspace);
    const fallback = generateDataBackedResponse(userMessage, language, snapshot);

    const llmReply = await callGeminiAdvisor(userMessage, language, snapshot);
    const reply = llmReply || fallback.reply;
    const mode: 'llm' | 'data_advisor' = llmReply ? 'llm' : 'data_advisor';

    // Persist interaction asynchronously without failing response if logging errors
    try {
      await prisma.aIInteraction.create({
        data: {
          userId,
          workspace: workspace === 'GENERAL' ? 'LMS' : workspace,
          feature: 'CHATBOT',
          prompt: userMessage,
          response: reply,
        },
      });
    } catch (logErr) {
      console.warn('AIInteraction log skipped:', logErr);
    }

    res.json({
      reply,
      response: reply, // backwards compatibility with existing LMS/Employment AI pages
      suggestions: fallback.suggestions,
      mode,
      language,
      timestamp: new Date(),
    });
  } catch (error: any) {
    console.error('AIChat Error:', error);
    res.status(500).json({ error: 'Failed to process AI query.' });
  }
};
