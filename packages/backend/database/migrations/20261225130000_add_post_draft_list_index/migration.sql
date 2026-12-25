-- CreateIndex
CREATE INDEX "PostDraft_ownerId_createdAt_id_idx" ON "PostDraft"("ownerId", "createdAt" DESC, "id" DESC);
