import React, { createContext, useContext, useState } from 'react';
import { WorkspaceType } from '../types';

interface AIAdvisorContextType {
  isOpen: boolean;
  workspaceContext: WorkspaceType | 'GENERAL';
  openAdvisor: (workspace?: WorkspaceType | 'GENERAL') => void;
  closeAdvisor: () => void;
}

const AIAdvisorContext = createContext<AIAdvisorContextType | undefined>(undefined);

export const AIAdvisorProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [workspaceContext, setWorkspaceContext] = useState<WorkspaceType | 'GENERAL'>('GENERAL');

  const openAdvisor = (workspace: WorkspaceType | 'GENERAL' = 'GENERAL') => {
    setWorkspaceContext(workspace);
    setIsOpen(true);
  };

  const closeAdvisor = () => setIsOpen(false);

  return (
    <AIAdvisorContext.Provider
      value={{ isOpen, workspaceContext, openAdvisor, closeAdvisor }}
    >
      {children}
    </AIAdvisorContext.Provider>
  );
};

export const useAIAdvisor = (): AIAdvisorContextType => {
  const ctx = useContext(AIAdvisorContext);
  if (!ctx) {
    return {
      isOpen: false,
      workspaceContext: 'GENERAL',
      openAdvisor: () => {},
      closeAdvisor: () => {},
    };
  }
  return ctx;
};
