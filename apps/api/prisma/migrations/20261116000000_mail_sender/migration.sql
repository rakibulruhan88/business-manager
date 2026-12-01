-- Owner-chosen invoice email sender. Only the encrypted app password is stored; no existing data changes.
CREATE TABLE "MailSender" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "fromEmail" TEXT NOT NULL,
    "smtpHost" TEXT NOT NULL DEFAULT 'smtp.gmail.com',
    "smtpPort" INTEGER NOT NULL DEFAULT 465,
    "encryptedPassword" TEXT NOT NULL,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MailSender_pkey" PRIMARY KEY ("id")
);
