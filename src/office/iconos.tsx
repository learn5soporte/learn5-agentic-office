import {
  ClipboardCheck, Compass, ConciergeBell, Cpu, Lightbulb, Palette, PieChart, TrendingUp, type LucideIcon,
} from 'lucide-react';
import type { Slug } from '../domain/types';

/** El icono dice la función del departamento, no su estado. */
export const ICONOS: Record<Slug, LucideIcon> = {
  lobby: ConciergeBell, strategy: Compass, growth: TrendingUp, creative: Palette,
  operations: ClipboardCheck, innovation: Lightbulb, finance: PieChart, tech: Cpu,
};
