import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Compass,
  Crosshair,
  Link2,
  Lock,
  MousePointer2,
  Pencil,
  Plus,
  Trash2,
  Unlink2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { CategoryConfig, SkillNode, SkillPlan, SkyEditorTool, XpLogEntry } from '../types/rpg';
import {
  calculateSkillDeletePenalty,
  getCategoryStats,
  getSkillVisualStatus,
  getStatusLabelRu,
  getXpForNextRank,
  isSkillCompleted,
} from '../utils/rpgMath';

interface ConstellationCanvasProps {
  categories: CategoryConfig[];
  skills: SkillNode[];
  logs: XpLogEntry[];
  plans: SkillPlan[];
  characterLevel: number;
  characterTotalXp: number;
  activeCategoryId: string | 'all';
  selectedSkillId: string | null;
  freeUnlockMode: boolean;
  onSelectCategory: (categoryId: string | 'all') => void;
  onSelectSkill: (skillId: string | null) => void;
  onMoveSkill: (skillId: string, x: number, y: number) => void;
  onRequestCreateAt: (categoryId: string, x: number, y: number) => void;
  onCreateCategory: () => void;
  onEditCategory: (category: CategoryConfig) => void;
  onEditSkill: (skill: SkillNode) => void;
  onDeleteSkill: (skillId: string) => void;
  onConnectSkills: (parentId: string, childId: string) => { ok: boolean; message: string };
  onDisconnectSkills: (skillAId: string, skillBId: string) => { ok: boolean; message: string };
}

// Deterministic pseudo-random generator for crisp background stars
function seededRandom(seed: number): number {
  const x = Math.sin(seed * 9301 + 49297) * 233280;
  return x - Math.floor(x);
}

const OVERVIEW_OFFSETS: Record<number, { x: number; y: number }> = {
  0: { x: -1240, y: 55 },
  1: { x: -620, y: -45 },
  2: { x: 0, y: 35 },
  3: { x: 620, y: -45 },
  4: { x: 1240, y: 55 },
};

function buildStarPolygonPoints(points: number, outerR: number, innerR: number): string {
  const coords: string[] = [];
  const step = Math.PI / points;
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = i * step - Math.PI / 2;
    coords.push(`${(Math.cos(angle) * r).toFixed(2)},${(Math.sin(angle) * r).toFixed(2)}`);
  }
  return coords.join(' ');
}

export const ConstellationCanvas: React.FC<ConstellationCanvasProps> = ({
  categories,
  skills,
  logs,
  plans,
  characterLevel,
  characterTotalXp,
  activeCategoryId,
  selectedSkillId,
  freeUnlockMode,
  onSelectCategory,
  onSelectSkill,
  onMoveSkill,
  onRequestCreateAt,
  onCreateCategory,
  onEditCategory,
  onEditSkill,
  onDeleteSkill,
  onConnectSkills,
  onDisconnectSkills,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [viewport, setViewport] = useState({ width: 1200, height: 760 });

  // Camera transform: pan (tx, ty) in screen pixels relative to viewport center, scale
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);

  const [hoveredSkillId, setHoveredSkillId] = useState<string | null>(null);
  const [hoveredEdgeKey, setHoveredEdgeKey] = useState<string | null>(null);

  // Constellation Graph Editor Tools (collapsed by default for clean sky)
  const [editorExpanded, setEditorExpanded] = useState(false);
  const [editorTool, setEditorTool] = useState<SkyEditorTool>('inspect');
  const [connectSourceId, setConnectSourceId] = useState<string | null>(null);
  const [disconnectSourceId, setDisconnectSourceId] = useState<string | null>(null);
  const [pointerWorldPos, setPointerWorldPos] = useState<{ x: number; y: number } | null>(null);
  const [pendingDeleteSkill, setPendingDeleteSkill] = useState<SkillNode | null>(null);
  const [toolFeedback, setToolFeedback] = useState<{ text: string; ok: boolean } | null>(null);

  const [draggingNode, setDraggingNode] = useState<{
    id: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);

  const [panningSky, setPanningSky] = useState<{
    startClientX: number;
    startClientY: number;
    origPanX: number;
    origPanY: number;
    moved: boolean;
  } | null>(null);

  const showFeedback = useCallback((text: string, ok: boolean) => {
    setToolFeedback({ text, ok });
  }, []);

  useEffect(() => {
    if (!toolFeedback) return;
    const t = window.setTimeout(() => setToolFeedback(null), 3200);
    return () => window.clearTimeout(t);
  }, [toolFeedback]);

  const switchTool = useCallback((tool: SkyEditorTool) => {
    setEditorTool(tool);
    setConnectSourceId(null);
    setDisconnectSourceId(null);
    setPendingDeleteSkill(null);
    setHoveredEdgeKey(null);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (pendingDeleteSkill) {
        setPendingDeleteSkill(null);
      } else if (connectSourceId) {
        setConnectSourceId(null);
      } else if (disconnectSourceId) {
        setDisconnectSourceId(null);
      } else if (editorTool !== 'inspect') {
        setEditorTool('inspect');
      } else if (editorExpanded) {
        setEditorExpanded(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pendingDeleteSkill, connectSourceId, disconnectSourceId, editorTool, editorExpanded]);

  // Measure container size responsively
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setViewport({ width: rect.width, height: rect.height });
      }
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Reset camera nicely when switching between Overview and Focused Constellation
  const centerView = useCallback(
    (targetCategory: string | 'all') => {
      if (targetCategory === 'all') {
        const fitScale = Math.max(0.32, Math.min(0.56, (viewport.width - 80) / 3100));
        setPan({ x: 0, y: 0 });
        setZoom(Number(fitScale.toFixed(2)));
      } else {
        setPan({ x: 0, y: -10 });
        const focusScale = viewport.width < 768 ? 0.72 : 1;
        setZoom(focusScale);
      }
    },
    [viewport.width]
  );

  useEffect(() => {
    centerView(activeCategoryId);
  }, [activeCategoryId, centerView]);

  const sortedCategories = useMemo(
    () => [...categories].sort((a, b) => a.order - b.order),
    [categories]
  );

  const categoryOffsetMap = useMemo(() => {
    const map = new Map<string, { x: number; y: number }>();
    const total = sortedCategories.length;
    const span = 620;
    const centerShift = ((total - 1) * span) / 2;
    sortedCategories.forEach((cat, idx) => {
      if (activeCategoryId === 'all') {
        if (total === 5 && OVERVIEW_OFFSETS[idx]) {
          map.set(cat.id, OVERVIEW_OFFSETS[idx]);
        } else {
          map.set(cat.id, {
            x: Math.round(idx * span - centerShift),
            y: idx % 2 === 0 ? 45 : -45,
          });
        }
      } else {
        map.set(cat.id, { x: 0, y: 0 });
      }
    });
    return map;
  }, [sortedCategories, activeCategoryId]);

  const visibleCategories = useMemo(() => {
    if (activeCategoryId === 'all') return sortedCategories;
    return sortedCategories.filter((c) => c.id === activeCategoryId);
  }, [sortedCategories, activeCategoryId]);

  const visibleSkills = useMemo(() => {
    if (activeCategoryId === 'all') return skills;
    return skills.filter((s) => s.categoryId === activeCategoryId);
  }, [skills, activeCategoryId]);

  const skillMap = useMemo(() => new Map(skills.map((s) => [s.id, s])), [skills]);
  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  const categoryStatsMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof getCategoryStats>>();
    categories.forEach((cat) => {
      map.set(cat.id, getCategoryStats(cat, skills, logs));
    });
    return map;
  }, [categories, skills, logs]);

  const plansBySkillMap = useMemo(() => {
    const map = new Map<string, SkillPlan[]>();
    plans.forEach((p) => {
      if (!p.targetSkillId) return;
      const list = map.get(p.targetSkillId) || [];
      list.push(p);
      map.set(p.targetSkillId, list);
    });
    return map;
  }, [plans]);

  // Background starfield (deterministic 240 stars)
  const backgroundStars = useMemo(() => {
    const stars = [];
    for (let i = 0; i < 240; i++) {
      const rx = seededRandom(i * 3 + 1);
      const ry = seededRandom(i * 3 + 2);
      const rz = seededRandom(i * 3 + 3);
      stars.push({
        id: i,
        xPct: rx * 100,
        yPct: ry * 100,
        r: 0.6 + rz * 1.6,
        opacity: 0.22 + rz * 0.68,
        layer: i % 3 === 0 ? 0.16 : i % 3 === 1 ? 0.08 : 0.03,
        twinkle: i % 7 === 0,
        tint: i % 11 === 0 ? '#E2C275' : i % 5 === 0 ? '#BAE6FD' : '#F8FAFC',
      });
    }
    return stars;
  }, []);

  // Convert screen coordinates -> world coordinates
  const screenToWorld = useCallback(
    (clientX: number, clientY: number) => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return { x: 0, y: 0 };
      const sx = clientX - rect.left - rect.width / 2 - pan.x;
      const sy = clientY - rect.top - rect.height / 2 - pan.y;
      return {
        x: Math.round(sx / zoom),
        y: Math.round(sy / zoom),
      };
    },
    [pan, zoom]
  );

  // Wheel zoom centered at cursor
  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.1 : 0.9;
    const nextZoom = Math.max(0.28, Math.min(2.2, zoom * factor));
    const rect = containerRef.current?.getBoundingClientRect();
    if (rect) {
      const mx = e.clientX - rect.left - rect.width / 2;
      const my = e.clientY - rect.top - rect.height / 2;
      const ratio = nextZoom / zoom;
      setPan((prev) => ({
        x: mx - (mx - prev.x) * ratio,
        y: my - (my - prev.y) * ratio,
      }));
    }
    setZoom(nextZoom);
  };

  const resolveCreateCoordinates = useCallback(
    (worldX: number, worldY: number): { categoryId: string; x: number; y: number } => {
      if (activeCategoryId !== 'all') {
        return { categoryId: activeCategoryId, x: worldX, y: worldY };
      }
      // In overview mode, snap to nearest constellation
      let nearestCat = sortedCategories[0];
      let nearestDist = Infinity;
      let nearestOffset = { x: 0, y: 0 };
      sortedCategories.forEach((cat) => {
        const off = categoryOffsetMap.get(cat.id) || { x: 0, y: 0 };
        const d = Math.hypot(worldX - off.x, worldY - off.y);
        if (d < nearestDist) {
          nearestDist = d;
          nearestCat = cat;
          nearestOffset = off;
        }
      });
      return {
        categoryId: nearestCat?.id || 'health',
        x: Math.round(worldX - nearestOffset.x),
        y: Math.round(worldY - nearestOffset.y),
      };
    },
    [activeCategoryId, sortedCategories, categoryOffsetMap]
  );

  const handleSkyPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const targetEl = e.target as HTMLElement | null;
    if (targetEl?.closest('[data-hud="true"], button, a, input, select, textarea')) {
      return;
    }

    if (editorTool === 'create') {
      const world = screenToWorld(e.clientX, e.clientY);
      const target = resolveCreateCoordinates(world.x, world.y);
      onRequestCreateAt(target.categoryId, target.x, target.y);
      return;
    }

    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setPanningSky({
      startClientX: e.clientX,
      startClientY: e.clientY,
      origPanX: pan.x,
      origPanY: pan.y,
      moved: false,
    });
  };

  const handleSkyPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (editorTool === 'connect' && connectSourceId) {
      setPointerWorldPos(screenToWorld(e.clientX, e.clientY));
    }

    if (draggingNode) {
      const dx = e.clientX - draggingNode.startClientX;
      const dy = e.clientY - draggingNode.startClientY;
      const dist = Math.hypot(dx, dy);
      if (dist > 4 || draggingNode.moved) {
        const newX = Math.round(draggingNode.origX + dx / zoom);
        const newY = Math.round(draggingNode.origY + dy / zoom);
        if (!draggingNode.moved) {
          setDraggingNode((prev) => (prev ? { ...prev, moved: true } : null));
        }
        onMoveSkill(draggingNode.id, newX, newY);
      }
      return;
    }

    if (panningSky) {
      const dx = e.clientX - panningSky.startClientX;
      const dy = e.clientY - panningSky.startClientY;
      if (Math.hypot(dx, dy) > 3 && !panningSky.moved) {
        setPanningSky((prev) => (prev ? { ...prev, moved: true } : null));
      }
      setPan({
        x: panningSky.origPanX + dx,
        y: panningSky.origPanY + dy,
      });
    }
  };

  const handleStarToolAction = (skill: SkillNode) => {
    if (editorTool === 'connect') {
      if (!connectSourceId) {
        setConnectSourceId(skill.id);
        setPointerWorldPos(null);
      } else if (connectSourceId === skill.id) {
        setConnectSourceId(null);
      } else {
        const res = onConnectSkills(connectSourceId, skill.id);
        showFeedback(res.message, res.ok);
        setConnectSourceId(null);
      }
      return;
    }

    if (editorTool === 'disconnect') {
      if (!disconnectSourceId) {
        setDisconnectSourceId(skill.id);
      } else if (disconnectSourceId === skill.id) {
        setDisconnectSourceId(null);
      } else {
        const res = onDisconnectSkills(disconnectSourceId, skill.id);
        showFeedback(res.message, res.ok);
        setDisconnectSourceId(null);
      }
      return;
    }

    if (editorTool === 'edit') {
      onEditSkill(skill);
      return;
    }

    if (editorTool === 'delete') {
      setPendingDeleteSkill(skill);
      return;
    }

    // Default inspect mode
    if (activeCategoryId === 'all') {
      onSelectCategory(skill.categoryId);
    }
    onSelectSkill(skill.id);
  };

  const handleSkyPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingNode) {
      if (!draggingNode.moved) {
        const node = skillMap.get(draggingNode.id);
        if (node) {
          handleStarToolAction(node);
        }
      }
      setDraggingNode(null);
      return;
    }

    if (panningSky) {
      if (!panningSky.moved) {
        if (editorTool === 'connect' && connectSourceId) {
          setConnectSourceId(null);
        } else if (editorTool === 'disconnect' && disconnectSourceId) {
          setDisconnectSourceId(null);
        } else if (editorTool === 'inspect') {
          onSelectSkill(null);
        }
      }
      setPanningSky(null);
      try {
        (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
      } catch {
        // ignore if not captured
      }
    }
  };

  const handleDoubleClickSky = (e: React.MouseEvent<HTMLDivElement>) => {
    if (activeCategoryId === 'all') return;
    // Ignore double clicks on buttons or nodes
    if ((e.target as HTMLElement).closest('[data-star-node="true"], [data-hud="true"], button')) {
      return;
    }
    const world = screenToWorld(e.clientX, e.clientY);
    onRequestCreateAt(activeCategoryId, world.x, world.y);
  };

  const activeCategory =
    activeCategoryId === 'all' ? null : categoryMap.get(activeCategoryId) || null;
  const activeStats = activeCategory ? categoryStatsMap.get(activeCategory.id) : null;

  const stepCategory = (direction: -1 | 1) => {
    const sequence: Array<string | 'all'> = ['all', ...sortedCategories.map((c) => c.id)];
    const currentIdx = sequence.indexOf(activeCategoryId);
    const nextIdx = (currentIdx + direction + sequence.length) % sequence.length;
    onSelectCategory(sequence[nextIdx]);
  };

  const transformString = `translate(${viewport.width / 2 + pan.x}, ${
    viewport.height / 2 + pan.y
  }) scale(${zoom})`;

  return (
    <div
      ref={containerRef}
      onWheel={handleWheel}
      onPointerDown={handleSkyPointerDown}
      onPointerMove={handleSkyPointerMove}
      onPointerUp={handleSkyPointerUp}
      onDoubleClick={handleDoubleClickSky}
      onContextMenu={(e) => {
        if (connectSourceId || disconnectSourceId) {
          e.preventDefault();
          setConnectSourceId(null);
          setDisconnectSourceId(null);
        }
      }}
      className={`relative w-full h-full overflow-hidden select-none bg-[#050811] ${
        editorTool === 'create'
          ? 'cursor-crosshair'
          : panningSky?.moved
            ? 'cursor-grabbing'
            : editorTool === 'inspect'
              ? 'cursor-grab'
              : 'cursor-default'
      }`}
    >
      {/* Atmospheric night sky radial wash */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 85% 65% at 50% 45%, rgba(20, 32, 66, 0.45) 0%, rgba(7, 11, 24, 0.85) 60%, #04060D 100%)',
        }}
      />

      {/* Parallax twinkling starfield */}
      <svg
        className="pointer-events-none absolute inset-0 w-full h-full"
        aria-hidden="true"
      >
        {backgroundStars.map((st) => {
          const offsetX = (pan.x * st.layer) % viewport.width;
          const offsetY = (pan.y * st.layer) % viewport.height;
          return (
            <circle
              key={st.id}
              cx={`${((st.xPct + (offsetX / viewport.width) * 100 + 200) % 100).toFixed(2)}%`}
              cy={`${((st.yPct + (offsetY / viewport.height) * 100 + 200) % 100).toFixed(2)}%`}
              r={st.r}
              fill={st.tint}
              opacity={st.opacity}
              style={
                st.twinkle
                  ? { animation: `subtle-twinkle ${3 + (st.id % 4)}s ease-in-out infinite` }
                  : undefined
              }
            />
          );
        })}
      </svg>

      {/* Main Interactive Constellation SVG */}
      <svg className="absolute inset-0 w-full h-full overflow-visible">
        <defs>
          <filter id="star-glow" x="-80%" y="-80%" width="260%" height="260%">
            <feGaussianBlur stdDeviation="4" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <filter id="nebula-blur" x="-60%" y="-60%" width="220%" height="220%">
            <feGaussianBlur stdDeviation="52" />
          </filter>
        </defs>

        <g transform={transformString}>
          {/* Nebula Clouds per Visible Constellation */}
          {visibleCategories.map((cat) => {
            const off = categoryOffsetMap.get(cat.id) || { x: 0, y: 0 };
            return (
              <g key={`nebula-${cat.id}`} transform={`translate(${off.x}, ${off.y})`} className="pointer-events-none">
                <ellipse
                  cx={0}
                  cy={0}
                  rx={270}
                  ry={250}
                  fill={cat.nebulaColor}
                  opacity={activeCategoryId === 'all' ? 0.34 : 0.42}
                  filter="url(#nebula-blur)"
                />
                <ellipse
                  cx={-70}
                  cy={-60}
                  rx={140}
                  ry={120}
                  fill={cat.accentColor}
                  opacity={0.09}
                  filter="url(#nebula-blur)"
                />
              </g>
            );
          })}

          {/* Constellation Edge Connections */}
          {visibleSkills.map((skill) => {
            const cat = categoryMap.get(skill.categoryId);
            const off = categoryOffsetMap.get(skill.categoryId) || { x: 0, y: 0 };
            const sx = skill.x + off.x;
            const sy = skill.y + off.y;
            const childStatus = getSkillVisualStatus(skill, skills, freeUnlockMode);

            return skill.parentIds.map((pid) => {
              const parent = skillMap.get(pid);
              if (!parent || parent.categoryId !== skill.categoryId) return null;
              const px = parent.x + off.x;
              const py = parent.y + off.y;
              const edgeKey = `${pid}->${skill.id}`;
              const isEdgeHovered = editorTool === 'disconnect' && hoveredEdgeKey === edgeKey;

              const isHighlighted =
                selectedSkillId === skill.id ||
                selectedSkillId === parent.id ||
                hoveredSkillId === skill.id ||
                hoveredSkillId === parent.id;

              const parentCompleted = isSkillCompleted(parent);
              const skillStarted = isSkillCompleted(skill) || skill.currentXp > 0 || skill.rank > 0;
              const bothUnlocked = parentCompleted && skillStarted;
              const pathAvailable =
                parentCompleted &&
                parent.completionGoal.trim().length > 0 &&
                childStatus !== 'locked';

              const strokeColor = isEdgeHovered
                ? '#F43F5E'
                : bothUnlocked
                  ? cat?.accentColor || '#E2C275'
                  : pathAvailable
                    ? '#93C5FD'
                    : '#475569';

              return (
                <g key={`edge-${pid}-${skill.id}`}>
                  {/* Soft glow beam for unlocked connections or break hover */}
                  {(bothUnlocked || isHighlighted || isEdgeHovered) && (
                    <line
                      x1={px}
                      y1={py}
                      x2={sx}
                      y2={sy}
                      stroke={strokeColor}
                      strokeWidth={isEdgeHovered ? 7 : isHighlighted ? 5 : 3.5}
                      strokeOpacity={isEdgeHovered ? 0.35 : bothUnlocked ? 0.25 : 0.16}
                      strokeLinecap="round"
                      className="pointer-events-none"
                    />
                  )}
                  <line
                    x1={px}
                    y1={py}
                    x2={sx}
                    y2={sy}
                    stroke={strokeColor}
                    strokeWidth={
                      isEdgeHovered
                        ? 3
                        : bothUnlocked
                          ? 1.9
                          : isHighlighted
                            ? 1.8
                            : 1.2
                    }
                    strokeOpacity={
                      isEdgeHovered ? 1 : bothUnlocked ? 0.92 : pathAvailable ? 0.55 : 0.35
                    }
                    strokeDasharray={
                      isEdgeHovered
                        ? '5 4'
                        : !bothUnlocked && !pathAvailable
                          ? '4 6'
                          : undefined
                    }
                    strokeLinecap="round"
                    className="pointer-events-none"
                  />
                  {/* Interactive hit target for breaking linear connections */}
                  {editorTool === 'disconnect' && (
                    <line
                      x1={px}
                      y1={py}
                      x2={sx}
                      y2={sy}
                      stroke="transparent"
                      strokeWidth={20}
                      strokeLinecap="round"
                      className="cursor-pointer"
                      onPointerEnter={() => setHoveredEdgeKey(edgeKey)}
                      onPointerLeave={() =>
                        setHoveredEdgeKey((prev) => (prev === edgeKey ? null : prev))
                      }
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        const res = onDisconnectSkills(pid, skill.id);
                        showFeedback(res.message, res.ok);
                        setHoveredEdgeKey(null);
                        setDisconnectSourceId(null);
                      }}
                    />
                  )}
                </g>
              );
            });
          })}

          {/* Live Connection Preview Beam */}
          {editorTool === 'connect' &&
            connectSourceId &&
            pointerWorldPos &&
            (() => {
              const src = skillMap.get(connectSourceId);
              if (!src) return null;
              const off = categoryOffsetMap.get(src.categoryId) || { x: 0, y: 0 };
              return (
                <line
                  x1={src.x + off.x}
                  y1={src.y + off.y}
                  x2={pointerWorldPos.x}
                  y2={pointerWorldPos.y}
                  stroke="#E2C275"
                  strokeWidth={2}
                  strokeDasharray="6 5"
                  strokeOpacity={0.85}
                  className="pointer-events-none"
                />
              );
            })()}

          {/* Overview Category Plates */}
          {activeCategoryId === 'all' &&
            sortedCategories.map((cat) => {
              const off = categoryOffsetMap.get(cat.id) || { x: 0, y: 0 };
              const stats = categoryStatsMap.get(cat.id);
              return (
                <g
                  key={`cat-label-${cat.id}`}
                  transform={`translate(${off.x}, ${off.y + 285})`}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => onSelectCategory(cat.id)}
                  className="cursor-pointer group"
                >
                  <rect
                    x={-130}
                    y={-28}
                    width={260}
                    height={56}
                    rx={4}
                    fill="rgba(9, 14, 27, 0.84)"
                    stroke={cat.accentColor}
                    strokeOpacity={0.35}
                    strokeWidth={1}
                  />
                  <text
                    x={0}
                    y={-3}
                    textAnchor="middle"
                    fill="#F8FAFC"
                    className="font-display font-semibold"
                    style={{ fontSize: '23px', letterSpacing: '0.04em' }}
                  >
                    {cat.name}
                  </text>
                  <text
                    x={0}
                    y={18}
                    textAnchor="middle"
                    fill={cat.accentColor}
                    className="font-mono-tabular"
                    style={{ fontSize: '12px' }}
                  >
                    Ур. {stats?.level ?? 1} · Пройдено {stats?.masteredSkills ?? 0}/{stats?.totalSkills ?? 0} звёзд
                  </text>
                </g>
              );
            })}

          {/* Interactive Star Nodes */}
          {visibleSkills.map((skill) => {
            const cat = categoryMap.get(skill.categoryId);
            const accent = cat?.accentColor || '#E2C275';
            const off = categoryOffsetMap.get(skill.categoryId) || { x: 0, y: 0 };
            const nx = skill.x + off.x;
            const ny = skill.y + off.y;

            const status = getSkillVisualStatus(skill, skills, freeUnlockMode);
            const isSelected = selectedSkillId === skill.id;
            const isHovered = hoveredSkillId === skill.id;

            const baseRadius =
              skill.tier === 'keystone' ? 20 : skill.tier === 'major' ? 15 : 11;
            const pointsCount =
              skill.tier === 'keystone' ? 8 : skill.tier === 'major' ? 6 : 4;

            const outerStarPts = buildStarPolygonPoints(
              pointsCount,
              baseRadius,
              baseRadius * 0.42
            );

            const xpNeeded = getXpForNextRank(skill);
            const xpRatio =
              status === 'mastered'
                ? 1
                : xpNeeded > 0
                  ? Math.min(1, skill.currentXp / xpNeeded)
                  : 0;
            const ringRadius = baseRadius + 8;
            const ringCircumference = 2 * Math.PI * ringRadius;
            const dashOffset = ringCircumference * (1 - xpRatio);

            const starFill =
              status === 'mastered'
                ? '#FEF3C7'
                : status === 'active'
                  ? accent
                  : status === 'available'
                    ? '#E2E8F0'
                    : '#334155';

            const starStroke =
              status === 'mastered'
                ? '#E2C275'
                : status === 'active'
                  ? '#F8FAFC'
                  : status === 'available'
                    ? '#93C5FD'
                    : '#475569';

            const isToolSource =
              connectSourceId === skill.id || disconnectSourceId === skill.id;
            const isDeleteHover = editorTool === 'delete' && isHovered;
            const skillPlans = plansBySkillMap.get(skill.id) || [];
            const activePlansForSkill = skillPlans.filter((p) => p.status === 'active');
            const hasActivePlan = activePlansForSkill.length > 0;
            const missingRoute = status !== 'locked' && !skill.completionGoal.trim();

            return (
              <g
                key={skill.id}
                data-star-node="true"
                transform={`translate(${nx}, ${ny})`}
                onPointerEnter={() => setHoveredSkillId(skill.id)}
                onPointerLeave={() =>
                  setHoveredSkillId((prev) => (prev === skill.id ? null : prev))
                }
                onPointerDown={(e) => {
                  if (e.button !== 0) return;
                  e.stopPropagation();
                  if (editorTool === 'inspect') {
                    setDraggingNode({
                      id: skill.id,
                      startClientX: e.clientX,
                      startClientY: e.clientY,
                      origX: skill.x,
                      origY: skill.y,
                      moved: false,
                    });
                  } else {
                    handleStarToolAction(skill);
                  }
                }}
                className="cursor-pointer"
              >
                {/* Invisible generous hit area for touch/mouse */}
                <circle r={Math.max(26, baseRadius + 14)} fill="transparent" />

                {/* Selection / Hover / Active Tool Reticle */}
                {(isSelected || isHovered || isToolSource) && (
                  <circle
                    r={ringRadius + 6}
                    fill="none"
                    stroke={
                      isDeleteHover
                        ? '#F43F5E'
                        : isToolSource || isSelected
                          ? '#E2C275'
                          : '#94A3B8'
                    }
                    strokeWidth={isToolSource || isSelected || isDeleteHover ? 1.8 : 1}
                    strokeDasharray={isSelected && !isToolSource ? '3 3' : undefined}
                    opacity={isToolSource || isSelected || isDeleteHover ? 0.95 : 0.6}
                  />
                )}

                {/* Ambient halo for active / mastered / available nodes */}
                {status !== 'locked' && (
                  <circle
                    r={baseRadius + 10}
                    fill={status === 'mastered' ? '#E2C275' : accent}
                    opacity={
                      status === 'mastered' ? 0.22 : status === 'active' ? 0.16 : 0.08
                    }
                    filter="url(#star-glow)"
                  />
                )}

                {/* XP Progress Ring around Star */}
                {(status === 'active' || status === 'available' || status === 'mastered') && (
                  <>
                    <circle
                      r={ringRadius}
                      fill="none"
                      stroke="rgba(148, 163, 184, 0.2)"
                      strokeWidth={2}
                    />
                    {xpRatio > 0 && (
                      <circle
                        r={ringRadius}
                        fill="none"
                        stroke={status === 'mastered' ? '#E2C275' : accent}
                        strokeWidth={2.2}
                        strokeLinecap="round"
                        strokeDasharray={ringCircumference}
                        strokeDashoffset={dashOffset}
                        transform="rotate(-90)"
                      />
                    )}
                  </>
                )}

                {/* Linked Planner Task Orbital Marker */}
                {hasActivePlan && (
                  <g transform={`translate(${(ringRadius * 0.75).toFixed(1)}, ${(-ringRadius * 0.75).toFixed(1)})`}>
                    <rect
                      x={-3.5}
                      y={-3.5}
                      width={7}
                      height={7}
                      transform="rotate(45)"
                      fill="#E2C275"
                      stroke="#050811"
                      strokeWidth={1.2}
                    />
                  </g>
                )}

                {/* Keystone subtle outer diamond frame */}
                {skill.tier === 'keystone' && (
                  <circle
                    r={baseRadius + 4}
                    fill="none"
                    stroke={status === 'locked' ? '#475569' : '#E2C275'}
                    strokeOpacity={status === 'locked' ? 0.3 : 0.55}
                    strokeWidth={1}
                  />
                )}

                {/* Main Star Polygon */}
                <polygon
                  points={outerStarPts}
                  fill={starFill}
                  stroke={starStroke}
                  strokeWidth={1.2}
                  filter={status !== 'locked' ? 'url(#star-glow)' : undefined}
                  opacity={status === 'locked' ? 0.65 : 1}
                />

                {/* Core sparkle */}
                {status !== 'locked' && (
                  <circle
                    r={skill.tier === 'keystone' ? 4 : 2.6}
                    fill="#FFFFFF"
                    opacity={0.95}
                  />
                )}

                {/* Subtle amber beacon dot when unlocked star still needs a finite route */}
                {missingRoute && (
                  <circle
                    cx={(-ringRadius * 0.78).toFixed(1)}
                    cy={(-ringRadius * 0.78).toFixed(1)}
                    r={2.8}
                    fill="#F59E0B"
                    stroke="#050811"
                    strokeWidth={1}
                  />
                )}

                {/* Clean Star Title Only (no noisy subtitle clutter under stars) */}
                {(activeCategoryId !== 'all' || isHovered || isSelected || skill.tier === 'keystone') && (
                  <g transform={`translate(0, ${ringRadius + 18})`} className="pointer-events-none">
                    <text
                      x={0}
                      y={0}
                      textAnchor="middle"
                      fill={
                        status === 'locked'
                          ? '#94A3B8'
                          : status === 'mastered'
                            ? '#FEF3C7'
                            : '#F1F5F9'
                      }
                      style={{
                        fontSize: activeCategoryId === 'all' ? '13px' : '13.5px',
                        fontWeight: isSelected || skill.tier !== 'minor' ? 600 : 500,
                        paintOrder: 'stroke',
                        stroke: '#050811',
                        strokeWidth: '4px',
                        strokeLinejoin: 'round',
                      }}
                    >
                      {skill.title}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
        </g>
      </svg>

      {/* Star Hover Card: Shows Star's Finite Route & Attached Planner Tasks/Plans */}
      {hoveredSkillId && !draggingNode && !panningSky?.moved && (() => {
        const hovered = skillMap.get(hoveredSkillId);
        if (!hovered) return null;
        const cat = categoryMap.get(hovered.categoryId);
        const off = categoryOffsetMap.get(hovered.categoryId) || { x: 0, y: 0 };
        const screenX = viewport.width / 2 + pan.x + (hovered.x + off.x) * zoom;
        const screenY = viewport.height / 2 + pan.y + (hovered.y + off.y) * zoom;
        const status = getSkillVisualStatus(hovered, skills, freeUnlockMode);
        const attachedPlans = (plansBySkillMap.get(hovered.id) || []).filter(
          (p) => p.status === 'active'
        );
        const completedPlansCount = (plansBySkillMap.get(hovered.id) || []).filter(
          (p) => p.status === 'completed'
        ).length;

        const cardW = 300;
        const left = Math.max(12, Math.min(viewport.width - cardW - 12, screenX + 26));
        const top = Math.max(72, Math.min(viewport.height - 230, screenY - 36));

        return (
          <div
            style={{ left: `${left}px`, top: `${top}px`, width: `${cardW}px` }}
            className="pointer-events-none absolute z-30 rpg-panel p-3.5 rounded-sm border-[#E2C275]/45 shadow-2xl space-y-2.5"
          >
            <div>
              <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                <span style={{ color: cat?.accentColor || '#E2C275' }}>
                  {cat?.name || 'Созвездие'}
                </span>
                <span className={status === 'mastered' ? 'text-[#E2C275]' : 'text-slate-300'}>
                  {getStatusLabelRu(status)}
                </span>
              </div>
              <div className="mt-0.5 font-display text-xl font-semibold text-[#F8FAFC] leading-tight">
                {hovered.title}
              </div>
            </div>

            <div className="pt-2 border-t border-white/10 text-xs">
              <div className="text-[11px] text-slate-400 mb-0.5">Конечный маршрут звезды</div>
              {hovered.completionGoal.trim() ? (
                <p className="text-slate-100 leading-snug">{hovered.completionGoal}</p>
              ) : (
                <p className="text-amber-300/90 leading-snug">
                  Не назначен — откройте звезду и задайте её финальную цель.
                </p>
              )}
            </div>

            <div className="pt-2 border-t border-white/10 text-xs space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>Привязанные планы и задачи</span>
                {completedPlansCount > 0 && (
                  <span className="font-mono-tabular text-slate-500">
                    Завершено: {completedPlansCount}
                  </span>
                )}
              </div>

              {attachedPlans.length === 0 ? (
                <p className="text-[11px] text-slate-500">
                  Активных планов на этой звезде пока нет.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {attachedPlans.slice(0, 3).map((plan) => {
                    const pendingCheckpoints = plan.checkpoints.filter((c) => !c.done);
                    return (
                      <div
                        key={plan.id}
                        className="p-2 bg-slate-950/80 border border-white/10 space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-medium text-[#F8E7B9] truncate">
                            {plan.title}
                          </span>
                          <span className="font-mono-tabular text-[11px] text-[#E2C275] shrink-0">
                            +{plan.plannedXp} XP
                          </span>
                        </div>
                        {plan.planType === 'quantity' && (
                          <div className="text-[11px] font-mono-tabular text-slate-300">
                            {plan.currentValue} / {plan.targetValue} {plan.unit}
                          </div>
                        )}
                        {plan.planType === 'timer' && (
                          <div className="text-[11px] font-mono-tabular text-slate-300">
                            {plan.timerMinutes > 0
                              ? `Таймер: ${plan.timerMinutes} мин`
                              : 'Режим секундомера'}
                          </div>
                        )}
                        {plan.planType === 'milestone' && (
                          <div className="text-[11px] text-slate-300 space-y-0.5">
                            <div className="font-mono-tabular text-slate-400">
                              Задач выполнено:{' '}
                              {plan.checkpoints.filter((c) => c.done).length}/
                              {plan.checkpoints.length}
                            </div>
                            {pendingCheckpoints.slice(0, 2).map((cp) => (
                              <div key={cp.id} className="truncate text-slate-200">
                                • {cp.label}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                  {attachedPlans.length > 3 && (
                    <div className="text-[11px] text-slate-400">
                      + ещё планов: {attachedPlans.length - 3}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* Top-Left Constellation Header HUD + Editor Tool Rail */}
      <div className="pointer-events-none absolute top-4 left-4 right-4 flex items-start justify-between gap-4 z-20">
        <div className="flex flex-col gap-2.5 items-start max-w-full">
          <div
            data-hud="true"
            onPointerDown={(e) => e.stopPropagation()}
            className="pointer-events-auto rpg-panel px-4 py-3 rounded-sm max-w-md"
          >
            {activeCategory ? (
              <div>
                <div className="flex items-center gap-3">
                  <span
                    className="inline-block w-2.5 h-2.5 rotate-45 shrink-0"
                    style={{ backgroundColor: activeCategory.accentColor }}
                  />
                  <h1 className="font-display text-2xl font-semibold tracking-wide text-[#F8FAFC] leading-none">
                    {activeCategory.name}
                  </h1>
                  <button
                    type="button"
                    onClick={() => onEditCategory(activeCategory)}
                    title="Настроить категорию"
                    className="p-1 text-slate-400 hover:text-[#E2C275] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#E2C275]"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="mt-1.5 text-xs text-slate-400 leading-relaxed">
                  {activeCategory.subtitle}
                </p>
                {activeStats && (
                  <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-300 font-mono-tabular">
                    <span style={{ color: activeCategory.accentColor }}>
                      Уровень {activeStats.level}
                    </span>
                    <span className="text-slate-600" aria-hidden="true">
                      ·
                    </span>
                    <span>
                      Звёзд: {activeStats.unlockedSkills}/{activeStats.totalSkills}
                    </span>
                    <span className="text-slate-600" aria-hidden="true">
                      ·
                    </span>
                    <span>
                      Пройдено: {activeStats.masteredSkills}/{activeStats.totalSkills}
                    </span>
                    <span className="text-slate-600" aria-hidden="true">
                      ·
                    </span>
                    <span>{activeStats.totalXp} XP</span>
                  </div>
                )}
              </div>
            ) : (
              <div>
                <h1 className="font-display text-2xl font-semibold tracking-wide text-[#F8FAFC] leading-none">
                  Весь небосвод
                </h1>
                <p className="mt-1.5 text-xs text-slate-400">
                  Пять созвездий развития. Выберите созвездие или звезду для детальной прокачки.
                </p>
              </div>
            )}
          </div>

          {/* Collapsible Constellation Graph Editor Toolbar */}
          <div
            data-hud="true"
            onPointerDown={(e) => e.stopPropagation()}
            className="pointer-events-auto flex flex-col items-start gap-1.5 max-w-[calc(100vw-32px)]"
          >
            <button
              type="button"
              onClick={() => {
                if (editorExpanded && editorTool !== 'inspect') {
                  switchTool('inspect');
                }
                setEditorExpanded((v) => !v);
              }}
              className={`rpg-panel px-3 py-1.5 rounded-sm flex items-center gap-2 text-xs font-medium transition-colors ${
                editorExpanded || editorTool !== 'inspect'
                  ? 'border-[#E2C275]/55 text-[#F8E7B9]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Link2 className="w-3.5 h-3.5 text-[#E2C275]" />
              <span>
                {editorExpanded || editorTool !== 'inspect'
                  ? 'Скрыть редактор'
                  : 'Редактор древа'}
              </span>
            </button>

            {(editorExpanded || editorTool !== 'inspect') && (
              <div
                className="rpg-panel p-1 rounded-sm flex flex-row md:flex-col flex-wrap md:flex-nowrap gap-0.5 max-w-[calc(100vw-32px)]"
                role="toolbar"
                aria-label="Редактор связей и звёзд"
              >
                {(
                  [
                    {
                      id: 'inspect',
                      label: 'Обзор и перенос',
                      icon: MousePointer2,
                    },
                    {
                      id: 'connect',
                      label: 'Соединить',
                      icon: Link2,
                    },
                    {
                      id: 'disconnect',
                      label: 'Разрыв',
                      icon: Unlink2,
                    },
                    {
                      id: 'create',
                      label: 'Создать звезду',
                      icon: Plus,
                    },
                    {
                      id: 'edit',
                      label: 'Редактировать звезду',
                      icon: Pencil,
                    },
                    {
                      id: 'delete',
                      label: 'Удалить звезду',
                      icon: Trash2,
                    },
                  ] as const
                ).map((tool) => {
                  const Icon = tool.icon;
                  const isActive = editorTool === tool.id;
                  const isDanger = tool.id === 'delete' || tool.id === 'disconnect';
                  return (
                    <button
                      key={tool.id}
                      type="button"
                      onClick={() => switchTool(tool.id)}
                      className={`flex items-center gap-2 px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 rounded-sm text-left ${
                        isActive
                          ? isDanger
                            ? 'bg-rose-500/20 text-rose-200 border border-rose-400/50'
                            : 'bg-[#E2C275]/20 text-[#F8E7B9] border border-[#E2C275]/55'
                          : 'text-slate-300 hover:text-white hover:bg-white/5 border border-transparent'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span>{tool.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Top-Right Sky Canvas Controls */}
        <div
          data-hud="true"
          onPointerDown={(e) => e.stopPropagation()}
          className="pointer-events-auto flex items-center gap-1.5 rpg-panel px-2 py-1.5 rounded-sm shrink-0"
        >
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.28, Number((z - 0.15).toFixed(2))))}
            className="p-1.5 text-slate-300 hover:text-white hover:bg-white/5 transition-colors"
            title="Уменьшить масштаб"
            aria-label="Уменьшить масштаб"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <span className="px-1.5 text-xs font-mono-tabular text-slate-300 min-w-[44px] text-center">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.2, Number((z + 0.15).toFixed(2))))}
            className="p-1.5 text-slate-300 hover:text-white hover:bg-white/5 transition-colors"
            title="Увеличить масштаб"
            aria-label="Увеличить масштаб"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => centerView(activeCategoryId)}
            className="p-1.5 text-slate-300 hover:text-[#E2C275] hover:bg-white/5 transition-colors"
            title="Центрировать вид"
            aria-label="Центрировать вид"
          >
            <Crosshair className="w-4 h-4" />
          </button>
        </div>
      </div>



      {/* Active Tool Status / Inline Delete Confirm / Feedback Banner */}
      {(pendingDeleteSkill || toolFeedback || editorTool !== 'inspect') && (
        <div
          data-hud="true"
          onPointerDown={(e) => e.stopPropagation()}
          className="pointer-events-auto absolute bottom-20 left-1/2 -translate-x-1/2 z-20 max-w-[calc(100%-24px)]"
        >
          {pendingDeleteSkill ? (
            (() => {
              const delPenalty = calculateSkillDeletePenalty(
                pendingDeleteSkill,
                characterLevel,
                characterTotalXp
              );
              return (
                <div className="rpg-panel px-4 py-2 rounded-sm flex flex-wrap items-center gap-3 border-rose-500/50">
                  <span className="text-xs text-slate-100">
                    Удалить звезду «{pendingDeleteSkill.title}»?{' '}
                    <span className="font-mono-tabular text-rose-300 font-semibold">
                      {delPenalty.appliedPenalty > 0
                        ? `Штраф: −${delPenalty.appliedPenalty} XP`
                        : 'Штраф: 0 XP (опыт на нуле)'}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const title = pendingDeleteSkill.title;
                      onDeleteSkill(pendingDeleteSkill.id);
                      setPendingDeleteSkill(null);
                      showFeedback(
                        delPenalty.appliedPenalty > 0
                          ? `Звезда «${title}» удалена (−${delPenalty.appliedPenalty} XP).`
                          : `Звезда «${title}» удалена.`,
                        true
                      );
                    }}
                    className="px-3 py-1 text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white transition-colors whitespace-nowrap shrink-0"
                  >
                    Удалить
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingDeleteSkill(null)}
                    className="px-2 py-1 text-xs text-slate-300 hover:text-white transition-colors whitespace-nowrap shrink-0"
                  >
                    Отмена
                  </button>
                </div>
              );
            })()
          ) : toolFeedback ? (
            <div
              className={`rpg-panel px-4 py-2 rounded-sm text-xs ${
                toolFeedback.ok
                  ? 'border-[#E2C275]/55 text-[#F8E7B9]'
                  : 'border-rose-500/55 text-rose-200'
              }`}
            >
              {toolFeedback.text}
            </div>
          ) : (
            <div className="rpg-panel px-4 py-2 rounded-sm flex items-center gap-3 border-[#E2C275]/45">
              <span className="text-xs text-slate-200">
                {editorTool === 'connect' &&
                  (connectSourceId
                    ? `От «${skillMap.get(connectSourceId)?.title || ''}» → выберите целевую звезду`
                    : 'Выберите первую звезду (источник связи)')}
                {editorTool === 'disconnect' &&
                  (disconnectSourceId
                    ? `Выберите вторую звезду для разрыва связи с «${
                        skillMap.get(disconnectSourceId)?.title || ''
                      }»`
                    : 'Нажмите на линию связи или выберите две звезды для разрыва')}
                {editorTool === 'create' &&
                  'Нажмите в любую точку звёздного неба, чтобы создать звезду'}
                {editorTool === 'edit' && 'Нажмите на любую звезду для редактирования'}
                {editorTool === 'delete' && 'Нажмите на звезду, которую хотите удалить'}
              </span>
              <button
                type="button"
                onClick={() => switchTool('inspect')}
                className="text-xs font-medium text-[#E2C275] hover:text-white underline underline-offset-2 whitespace-nowrap shrink-0"
              >
                Завершить
              </button>
            </div>
          )}
        </div>
      )}

      {/* Subtle Canvas Hint Bottom-Left (when in default inspect mode) */}
      {editorTool === 'inspect' && !pendingDeleteSkill && !toolFeedback && (
        <div className="pointer-events-none hidden xl:flex absolute bottom-20 left-4 items-center gap-2 text-[11px] text-slate-500">
          <span>Перетаскивайте звёзды для изменения формы</span>
          <span aria-hidden="true">·</span>
          <span>Двойной клик по небу создаёт звезду</span>
          {freeUnlockMode && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-[#E2C275]/90 inline-flex items-center gap-1">
                <Lock className="w-3 h-3" /> Свободная прокачка включена
              </span>
            </>
          )}
        </div>
      )}

      {/* Bottom Sky Constellation Compass Switcher */}
      <div
        data-hud="true"
        onPointerDown={(e) => e.stopPropagation()}
        className="pointer-events-auto absolute bottom-4 left-1/2 -translate-x-1/2 z-20 max-w-[calc(100%-24px)]"
      >
        <div className="rpg-panel px-2 py-1.5 rounded-sm flex items-center gap-1 overflow-x-auto">
          <button
            type="button"
            onClick={() => stepCategory(-1)}
            className="p-2 text-slate-400 hover:text-[#E2C275] transition-colors shrink-0"
            title="Предыдущее созвездие"
            aria-label="Предыдущее созвездие"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => onSelectCategory('all')}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 rounded-sm ${
              activeCategoryId === 'all'
                ? 'bg-[#E2C275]/18 text-[#F8E7B9] border border-[#E2C275]/45'
                : 'text-slate-300 hover:text-white hover:bg-white/5 border border-transparent'
            }`}
          >
            <Compass className="w-3.5 h-3.5" />
            <span>Весь небосвод</span>
          </button>

          <div className="h-4 w-px bg-slate-700/70 mx-0.5 shrink-0" />

          {sortedCategories.map((cat) => {
            const isActive = activeCategoryId === cat.id;
            const stats = categoryStatsMap.get(cat.id);
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => onSelectCategory(cat.id)}
                className={`flex items-center gap-2 px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 rounded-sm ${
                  isActive
                    ? 'bg-white/10 text-white border border-white/25'
                    : 'text-slate-300 hover:text-white hover:bg-white/5 border border-transparent'
                }`}
              >
                <span
                  className="inline-block w-2 h-2 rotate-45 shrink-0"
                  style={{ backgroundColor: cat.accentColor }}
                />
                <span>{cat.name}</span>
                <span className="font-mono-tabular text-[11px] text-slate-400">
                  {stats?.level ?? 1}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={onCreateCategory}
            className="p-2 text-slate-400 hover:text-[#E2C275] transition-colors shrink-0 border-l border-white/10 ml-0.5 pl-2.5"
            title="Добавить созвездие"
            aria-label="Добавить созвездие"
          >
            <Plus className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => stepCategory(1)}
            className="p-2 text-slate-400 hover:text-[#E2C275] transition-colors shrink-0"
            title="Следующее созвездие"
            aria-label="Следующее созвездие"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
