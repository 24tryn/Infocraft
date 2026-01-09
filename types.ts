export type ElementType = 'text' | 'shape' | 'icon' | 'chart' | 'image';

export interface CanvasElement {
  id: string;
  type: ElementType;
  x: number;
  y: number;
  width: number;
  height: number;
  content?: string;
  color?: string;
  fontSize?: number;
  fontWeight?: string;
  opacity?: number;
  rotation?: number;
  shapeType?: 'rect' | 'circle' | 'triangle';
  chartData?: any[];
  zIndex: number;
}

export type SidebarTab = 
  | 'Templates' 
  | 'Text' 
  | 'Shapes' 
  | 'Icons' 
  | 'Uploads' 
  | 'Charts'
  | 'Hand'
  | 'Collaboration';

export interface PresenceUser {
  id: string;
  name: string;
  color: string;
  cursorX: number;
  cursorY: number;
  isAi?: boolean;
  isTyping?: boolean;
  status?: 'online' | 'away' | 'focus';
}