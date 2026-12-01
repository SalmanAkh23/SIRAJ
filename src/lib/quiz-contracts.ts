export interface PublicExamQuestion {
  id: string;
  question: string;
  options: string[];
  category: string;
}

export interface ExamReviewItem {
  id: string;
  question: string;
  options: string[];
  category: string;
  chosenIndex: number | null;
  correctIndex: number;
  isCorrect: boolean;
  explanation: string;
}

export interface ExamSubmitResponse {
  sessionId: string;
  submittedAt: string;
  totalQuestions: number;
  answeredCount: number;
  unansweredCount: number;
  correctCount: number;
  wrongCount: number;
  score: number;
  violationCount: number;
  categoryBreakdown: {
    category: string;
    correct: number;
    total: number;
  }[];
  review: ExamReviewItem[];
}
