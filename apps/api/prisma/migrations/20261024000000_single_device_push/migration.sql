-- Push destination for the currently active session only. No passwords or tokens enter audit metadata.
ALTER TABLE "User" ADD COLUMN "sessionPushToken" TEXT;
