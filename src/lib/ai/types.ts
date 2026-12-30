export interface ArticleAnalysisInput {
  title: string;
  summary: string;
  content?: string | null;
  sourceName: string;
  url: string;
  publishedAt: string;
  relatedTitles?: string[];
}

export interface ArticleAnalysisResult {
  method: "AI" | "DETERMINISTIC";
  provider: string;
  model: string | null;
  summary: string;
  keyPoints: string[];
  whatChanged: string;
  whyItMatters: string;
  whoIsAffected: string;
  whatsNext: string;
  glossary: Array<{ term: string; explanation: string }>;
  opportunities: string;
  implications: string;
  confidenceNote: string;
}

export interface ResearchContextItem {
  type: "ARTICLE" | "MODEL" | "REPOSITORY" | "PAPER" | "RISK" | "PRODUCT" | "CHANGE";
  title: string;
  snippet: string;
  source: string;
  url: string | null;
  date: string;
}

export interface ResearchAnswerResult {
  answer: string;
  method: "AI" | "DETERMINISTIC_RAG";
  provider: string;
  model: string | null;
  citations: Array<{
    title: string;
    url: string | null;
    source: string;
    date: string;
    type: string;
  }>;
}

export interface AIProvider {
  name: string;
  model: string;
  analyzeArticle(input: ArticleAnalysisInput): Promise<ArticleAnalysisResult>;
  answerResearchQuestion(
    question: string,
    context: ResearchContextItem[]
  ): Promise<ResearchAnswerResult>;
}
