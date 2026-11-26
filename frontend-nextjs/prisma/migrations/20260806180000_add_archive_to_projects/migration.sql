-- AlterTable: Add archive columns to projects table
ALTER TABLE "projects" ADD COLUMN "is_archived" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "projects" ADD COLUMN "archived_at" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "projects_is_archived_idx" ON "projects"("is_archived");
