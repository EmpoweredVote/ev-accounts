import { useCallback, useEffect } from 'react';
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  useNodesState,
  useEdgesState,
  type Node,
  type Edge,
} from '@xyflow/react';
import dagre from '@dagrejs/dagre';
import { useNavigate } from 'react-router';
import { apiFetch } from '../lib/api';

/**
 * The fill behind a node's white label, and the colour the legend shows for that tier.
 *
 * 🔴 THESE ARE INLINE STYLES SET IN JAVASCRIPT, SO THERE IS NO `dark:` HALF TO REACH FOR:
 * one value has to work on BOTH canvases. That makes the choice a WINDOW rather than a
 * direction — dark enough for a 12px white label (4.5:1), light enough to keep an edge
 * against the library's dark canvas (3:1). The window is ONE Tailwind step wide:
 *
 *     inform     slate-500   white 4.76:1  ·  on #fff 4.76:1  ·  on #141414 3.87:1
 *     connected  blue-600    white 5.17:1  ·  on #fff 5.17:1  ·  on #141414 3.56:1
 *     empowered  green-700   white 5.02:1  ·  on #fff 5.02:1  ·  on #141414 3.67:1
 *
 * slate-600, blue-700 and green-800 are each ONE STEP darker and each loses the dark
 * canvas (2.43, 2.75, 2.58). The three values that shipped before — slate-400, blue-500,
 * green-500 — are each one step lighter and each loses the white label (2.56, 3.68, 2.28).
 *
 * ⚠ #141414 IS THE LIBRARY'S DARK CANVAS, NOT THE CARD'S gray-900. @xyflow/react ships both
 * themes and lightningcss collapses them onto `color-scheme`, so the canvas flips with the
 * theme by a route this app never writes down. Measured on the rendered page, not read off
 * class names — a colour passed as a style object is in no className for a scan to find.
 *
 * ▶ The legend on InviteTreePage imports THIS object. A legend holding its own copy of the
 *   hex values is a legend that can go on telling the truth about colours nothing renders.
 */
export const TIER_COLORS: Record<string, string> = {
  inform: '#64748b',
  connected: '#2563eb',
  empowered: '#15803d',
};

/** The same window. An edge carries no text, but it still needs an edge of its own: 1.4.11. */
export const EDGE_COLOR = '#64748b';

const NODE_WIDTH = 200;
const NODE_HEIGHT = 60;

function getLayoutedElements(nodes: Node[], edges: Edge[]) {
  const g = new dagre.graphlib.Graph();
  g.setDefaultEdgeLabel(() => ({}));
  g.setGraph({ rankdir: 'TB', ranksep: 80, nodesep: 40 });

  nodes.forEach((node) => g.setNode(node.id, { width: NODE_WIDTH, height: NODE_HEIGHT }));
  edges.forEach((edge) => g.setEdge(edge.source, edge.target));
  dagre.layout(g);

  return {
    nodes: nodes.map((node) => {
      const { x, y } = g.node(node.id);
      return { ...node, position: { x: x - NODE_WIDTH / 2, y: y - NODE_HEIGHT / 2 } };
    }),
    edges,
  };
}

interface RpcNode {
  id: string;
  data: { label: string; tier: string; account_standing: string | null };
}
interface RpcEdge { id: string; source: string; target: string }
interface TreeData {
  nodes: RpcNode[];
  edges: RpcEdge[];
}

export function InviteTree({ rootUserId }: { rootUserId?: string }) {
  const navigate = useNavigate();
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);

  useEffect(() => {
    const path = rootUserId
      ? `/admin/invites/tree/${rootUserId}`
      : '/admin/invites/tree';
    apiFetch<TreeData>(path).then((data) => {
      const rfNodes: Node[] = data.nodes.map((n) => ({
        id: n.id,
        data: { label: `${n.data.label}\n${n.data.tier}` },
        position: { x: 0, y: 0 },
        style: {
          background: TIER_COLORS[n.data.tier] || TIER_COLORS.inform,
          color: '#fff',
          border:
            n.data.account_standing === 'suspended'
              ? '3px solid #ef4444'
              : '1px solid #e5e7eb',
          borderRadius: '8px',
          padding: '10px',
          width: NODE_WIDTH,
          fontSize: '12px',
          textAlign: 'center' as const,
          cursor: 'pointer',
        },
      }));

      const rfEdges: Edge[] = data.edges.map((e, i) => ({
        id: `e-${i}`,
        source: e.source,
        target: e.target,
        type: 'smoothstep',
        style: { stroke: EDGE_COLOR },
      }));

      const layouted = getLayoutedElements(rfNodes, rfEdges);
      setNodes(layouted.nodes);
      setEdges(layouted.edges);
    }).catch(() => {
      // Silently fail — tree shows empty state when API is unavailable
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rootUserId]);

  const onNodeClick = useCallback(
    (_: React.MouseEvent, node: Node) => {
      navigate(`/admin/accounts/${node.id}`);
    },
    [navigate]
  );

  return (
    <div style={{ height: '600px', width: '100%' }}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onNodeClick={onNodeClick}
        fitView
        proOptions={{ hideAttribution: true }}
      >
        <Background />
        <Controls />
        <MiniMap
          nodeColor={(node) => {
            const tier = String(node.data?.label ?? '').split('\n')[1] ?? '';
            return TIER_COLORS[tier] || TIER_COLORS.inform;
          }}
        />
      </ReactFlow>
    </div>
  );
}
