export type ThemeMode = 'system' | 'light' | 'dark' | 'glass-dark' | 'glass-light';
export type ViewMode = 'reader' | 'live' | 'source';
export type FontFamily = 'sans' | 'serif' | 'mono';
export type SidebarTab = 'files' | 'outline';

export interface TabDocument {
  id: string;
  title: string;
  path: string | null;
  content: string;
  savedContent: string;
  dirty: boolean;
  mode: ViewMode;
  scrollTop: number;
}

export interface TreeNode {
  name: string;
  path: string;
  isDir: boolean;
  children: TreeNode[];
}

export interface HeadingItem {
  level: number;
  text: string;
  slug: string;
  line: number;
}

export interface DocumentStats {
  words: number;
  chars: number;
  readingMinutes: number;
}

export interface AppSettings {
  theme: ThemeMode;
  fontFamily: FontFamily;
  fontSize: number;
  docWidth: number;
  glassOpacity: number;
  sidebarOpen: boolean;
  sidebarTab: SidebarTab;
  zenMode: boolean;
}
