import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { apiHandler } from "@/lib/api-handler";

type Params = { params: Promise<{ id: string }> };

// PATCH /api/projects/[id]/archive — arsipkan proyek
export const PATCH = apiHandler(async (_req: NextRequest, { params }: Params) => {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;

  const project = await prisma.project.findUnique({ where: { id: BigInt(id) } });
  if (!project) return NextResponse.json({ error: "Proyek tidak ditemukan" }, { status: 404 });
  if (project.isArchived) return NextResponse.json({ error: "Proyek sudah diarsipkan" }, { status: 400 });

  const updated = await prisma.project.update({
    where: { id: BigInt(id) },
    data: {
      isArchived: true,
      archivedAt: new Date(),
    },
  });

  return NextResponse.json({
    data: {
      id: Number(updated.id),
      name: updated.name,
      is_archived: updated.isArchived,
      archived_at: updated.archivedAt,
    },
  });
});
