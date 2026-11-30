-- CreateEnum
CREATE TYPE "member_role" AS ENUM ('owner', 'driver');

-- CreateEnum
CREATE TYPE "number_reset" AS ENUM ('never', 'yearly', 'monthly');

-- CreateEnum
CREATE TYPE "pay_type" AS ENUM ('Per mile', 'Percentage', 'Hourly');

-- CreateEnum
CREATE TYPE "employee_status" AS ENUM ('Active', 'On leave');

-- CreateEnum
CREATE TYPE "driver_type" AS ENUM ('Owner operator', 'Company driver');

-- CreateEnum
CREATE TYPE "percent_basis" AS ENUM ('gross', 'linehaul');

-- CreateEnum
CREATE TYPE "pay_frequency" AS ENUM ('Weekly', 'Biweekly');

-- CreateEnum
CREATE TYPE "truck_status" AS ENUM ('Active', 'In shop', 'Out of service');

-- CreateEnum
CREATE TYPE "load_status" AS ENUM ('Booked', 'In transit', 'Delivered', 'Invoiced');

-- CreateEnum
CREATE TYPE "invoice_status" AS ENUM ('Not invoiced', 'Sent', 'Paid');

-- CreateEnum
CREATE TYPE "document_kind" AS ENUM ('rate_con');

-- CreateEnum
CREATE TYPE "settlement_status" AS ENUM ('Open', 'Paid');

-- CreateEnum
CREATE TYPE "expense_category" AS ENUM ('Fuel', 'Tolls', 'Repairs', 'Insurance', 'Permits', 'Other');

-- CreateTable
CREATE TABLE "organizations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "organizations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "members" (
    "user_id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "role" "member_role" NOT NULL,
    "email" TEXT,
    "display_name" TEXT,
    "employee_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "members_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "settings" (
    "organization_id" UUID NOT NULL,
    "company_name" TEXT NOT NULL DEFAULT '',
    "company_owner" TEXT NOT NULL DEFAULT '',
    "company_address" TEXT NOT NULL DEFAULT '',
    "company_phone" TEXT NOT NULL DEFAULT '',
    "company_email" TEXT NOT NULL DEFAULT '',
    "company_mc" TEXT NOT NULL DEFAULT '',
    "company_dot" TEXT NOT NULL DEFAULT '',
    "company_ein" TEXT NOT NULL DEFAULT '',
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "tax_label" TEXT NOT NULL DEFAULT 'Sales tax',
    "tax_rate" DECIMAL(6,3) NOT NULL DEFAULT 0,
    "default_terms" TEXT NOT NULL DEFAULT 'Net 30',
    "fuel_surcharge_per_mile" DECIMAL(10,4) NOT NULL DEFAULT 0,
    "invoice_prefix" TEXT NOT NULL DEFAULT 'INV-',
    "invoice_next" INTEGER NOT NULL DEFAULT 1001,
    "receipt_prefix" TEXT NOT NULL DEFAULT 'RCT-',
    "receipt_next" INTEGER NOT NULL DEFAULT 1001,
    "pad" INTEGER NOT NULL DEFAULT 4,
    "number_reset" "number_reset" NOT NULL DEFAULT 'never',
    "sequence_period" TEXT NOT NULL DEFAULT '',
    "onboarded" BOOLEAN NOT NULL DEFAULT false,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "settings_pkey" PRIMARY KEY ("organization_id")
);

-- CreateTable
CREATE TABLE "employees" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "ref" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'Company Driver',
    "cdl" TEXT NOT NULL DEFAULT '',
    "phone" TEXT NOT NULL DEFAULT '',
    "pay_type" "pay_type" NOT NULL DEFAULT 'Per mile',
    "pay_rate" DECIMAL(10,4) NOT NULL DEFAULT 0,
    "hired_on" DATE,
    "status" "employee_status" NOT NULL DEFAULT 'Active',
    "driver_type" "driver_type",
    "percent" DECIMAL(6,3),
    "percent_basis" "percent_basis",
    "pay_frequency" "pay_frequency",
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "employees_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employee_fixed_deductions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "employee_id" UUID NOT NULL,
    "ref" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "employee_fixed_deductions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trucks" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "ref" TEXT NOT NULL,
    "unit" TEXT NOT NULL,
    "year" INTEGER,
    "make" TEXT NOT NULL DEFAULT '',
    "model" TEXT NOT NULL DEFAULT '',
    "vin" TEXT NOT NULL DEFAULT '',
    "plate" TEXT NOT NULL DEFAULT '',
    "odometer" INTEGER NOT NULL DEFAULT 0,
    "last_service_miles" INTEGER NOT NULL DEFAULT 0,
    "service_interval_miles" INTEGER NOT NULL DEFAULT 25000,
    "status" "truck_status" NOT NULL DEFAULT 'Active',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "trucks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "clients" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "ref" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "contact" TEXT NOT NULL DEFAULT '',
    "phone" TEXT NOT NULL DEFAULT '',
    "email" TEXT NOT NULL DEFAULT '',
    "address" TEXT NOT NULL DEFAULT '',
    "terms" TEXT NOT NULL DEFAULT '',
    "open_balance" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "clients_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "loads" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "ref" TEXT NOT NULL,
    "load_number" TEXT,
    "broker_load_number" TEXT,
    "broker_name" TEXT,
    "broker_mc" TEXT,
    "client_id" UUID,
    "driver_id" UUID,
    "truck_id" UUID,
    "origin" TEXT NOT NULL DEFAULT '',
    "destination" TEXT NOT NULL DEFAULT '',
    "miles" INTEGER NOT NULL DEFAULT 0,
    "pickup_date" DATE,
    "delivery_date" DATE,
    "rate" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "fuel_surcharge" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "accessorials" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "accessorial_note" TEXT NOT NULL DEFAULT '',
    "status" "load_status" NOT NULL DEFAULT 'Booked',
    "commodity" TEXT NOT NULL DEFAULT '',
    "weight_lbs" INTEGER NOT NULL DEFAULT 0,
    "po_number" TEXT NOT NULL DEFAULT '',
    "notes" TEXT NOT NULL DEFAULT '',
    "invoice_status" "invoice_status" NOT NULL DEFAULT 'Not invoiced',
    "invoice_date" DATE,
    "paid_date" DATE,
    "invoice_number" TEXT,
    "receipt_number" TEXT,
    "settlement_week" DATE,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "loads_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "load_stops" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "load_id" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "location" TEXT NOT NULL,

    CONSTRAINT "load_stops_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "load_documents" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "load_id" UUID NOT NULL,
    "kind" "document_kind" NOT NULL DEFAULT 'rate_con',
    "name" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "added_on" DATE NOT NULL,
    "data_url" TEXT NOT NULL,

    CONSTRAINT "load_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "settlements" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "ref" TEXT NOT NULL,
    "employee_id" UUID,
    "driver_name" TEXT NOT NULL,
    "period_start" DATE NOT NULL,
    "period_end" DATE NOT NULL,
    "weeks" INTEGER NOT NULL DEFAULT 1,
    "status" "settlement_status" NOT NULL DEFAULT 'Open',
    "note" TEXT NOT NULL DEFAULT '',
    "created_on" DATE NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "settlements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "settlement_loads" (
    "settlement_id" UUID NOT NULL,
    "load_id" UUID NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "settlement_loads_pkey" PRIMARY KEY ("settlement_id","load_id")
);

-- CreateTable
CREATE TABLE "settlement_deductions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "settlement_id" UUID NOT NULL,
    "ref" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "auto" BOOLEAN NOT NULL DEFAULT false,
    "position" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "settlement_deductions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "expenses" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "ref" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "category" "expense_category" NOT NULL,
    "truck_id" UUID,
    "load_id" UUID,
    "driver_id" UUID,
    "state" TEXT NOT NULL DEFAULT '',
    "vendor" TEXT NOT NULL DEFAULT '',
    "gallons" DECIMAL(10,3) NOT NULL DEFAULT 0,
    "amount" DECIMAL(12,2) NOT NULL,
    "note" TEXT NOT NULL DEFAULT '',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "expenses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "maintenance_records" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "ref" TEXT NOT NULL,
    "truck_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "odometer" INTEGER NOT NULL DEFAULT 0,
    "type" TEXT NOT NULL,
    "vendor" TEXT NOT NULL DEFAULT '',
    "cost" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "note" TEXT NOT NULL DEFAULT '',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "maintenance_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ifta_entries" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "ref" TEXT NOT NULL,
    "quarter" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "miles" INTEGER NOT NULL DEFAULT 0,
    "tax_paid_gallons" DECIMAL(10,3) NOT NULL DEFAULT 0,

    CONSTRAINT "ifta_entries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "members_employee_id_key" ON "members"("employee_id");

-- CreateIndex
CREATE INDEX "members_organization_id_idx" ON "members"("organization_id");

-- CreateIndex
CREATE INDEX "employees_organization_id_name_idx" ON "employees"("organization_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "employees_organization_id_ref_key" ON "employees"("organization_id", "ref");

-- CreateIndex
CREATE UNIQUE INDEX "employee_fixed_deductions_employee_id_ref_key" ON "employee_fixed_deductions"("employee_id", "ref");

-- CreateIndex
CREATE UNIQUE INDEX "trucks_organization_id_ref_key" ON "trucks"("organization_id", "ref");

-- CreateIndex
CREATE INDEX "clients_organization_id_name_idx" ON "clients"("organization_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "clients_organization_id_ref_key" ON "clients"("organization_id", "ref");

-- CreateIndex
CREATE INDEX "loads_organization_id_pickup_date_idx" ON "loads"("organization_id", "pickup_date");

-- CreateIndex
CREATE INDEX "loads_organization_id_status_idx" ON "loads"("organization_id", "status");

-- CreateIndex
CREATE INDEX "loads_driver_id_idx" ON "loads"("driver_id");

-- CreateIndex
CREATE INDEX "loads_truck_id_idx" ON "loads"("truck_id");

-- CreateIndex
CREATE INDEX "loads_client_id_idx" ON "loads"("client_id");

-- CreateIndex
CREATE UNIQUE INDEX "loads_organization_id_ref_key" ON "loads"("organization_id", "ref");

-- CreateIndex
CREATE UNIQUE INDEX "load_stops_load_id_position_key" ON "load_stops"("load_id", "position");

-- CreateIndex
CREATE UNIQUE INDEX "load_documents_load_id_kind_key" ON "load_documents"("load_id", "kind");

-- CreateIndex
CREATE INDEX "settlements_employee_id_idx" ON "settlements"("employee_id");

-- CreateIndex
CREATE UNIQUE INDEX "settlements_organization_id_ref_key" ON "settlements"("organization_id", "ref");

-- CreateIndex
CREATE INDEX "settlement_loads_load_id_idx" ON "settlement_loads"("load_id");

-- CreateIndex
CREATE UNIQUE INDEX "settlement_deductions_settlement_id_ref_key" ON "settlement_deductions"("settlement_id", "ref");

-- CreateIndex
CREATE INDEX "expenses_organization_id_date_idx" ON "expenses"("organization_id", "date");

-- CreateIndex
CREATE INDEX "expenses_truck_id_idx" ON "expenses"("truck_id");

-- CreateIndex
CREATE INDEX "expenses_load_id_idx" ON "expenses"("load_id");

-- CreateIndex
CREATE INDEX "expenses_driver_id_idx" ON "expenses"("driver_id");

-- CreateIndex
CREATE UNIQUE INDEX "expenses_organization_id_ref_key" ON "expenses"("organization_id", "ref");

-- CreateIndex
CREATE INDEX "maintenance_records_truck_id_date_idx" ON "maintenance_records"("truck_id", "date");

-- CreateIndex
CREATE UNIQUE INDEX "maintenance_records_organization_id_ref_key" ON "maintenance_records"("organization_id", "ref");

-- CreateIndex
CREATE INDEX "ifta_entries_organization_id_quarter_idx" ON "ifta_entries"("organization_id", "quarter");

-- CreateIndex
CREATE UNIQUE INDEX "ifta_entries_organization_id_ref_key" ON "ifta_entries"("organization_id", "ref");

-- AddForeignKey
ALTER TABLE "members" ADD CONSTRAINT "members_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "members" ADD CONSTRAINT "members_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "settings" ADD CONSTRAINT "settings_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employees" ADD CONSTRAINT "employees_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_fixed_deductions" ADD CONSTRAINT "employee_fixed_deductions_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trucks" ADD CONSTRAINT "trucks_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clients" ADD CONSTRAINT "clients_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "loads" ADD CONSTRAINT "loads_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "loads" ADD CONSTRAINT "loads_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "loads" ADD CONSTRAINT "loads_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "loads" ADD CONSTRAINT "loads_truck_id_fkey" FOREIGN KEY ("truck_id") REFERENCES "trucks"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "load_stops" ADD CONSTRAINT "load_stops_load_id_fkey" FOREIGN KEY ("load_id") REFERENCES "loads"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "load_documents" ADD CONSTRAINT "load_documents_load_id_fkey" FOREIGN KEY ("load_id") REFERENCES "loads"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "settlements" ADD CONSTRAINT "settlements_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "settlements" ADD CONSTRAINT "settlements_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "settlement_loads" ADD CONSTRAINT "settlement_loads_settlement_id_fkey" FOREIGN KEY ("settlement_id") REFERENCES "settlements"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "settlement_loads" ADD CONSTRAINT "settlement_loads_load_id_fkey" FOREIGN KEY ("load_id") REFERENCES "loads"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "settlement_deductions" ADD CONSTRAINT "settlement_deductions_settlement_id_fkey" FOREIGN KEY ("settlement_id") REFERENCES "settlements"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_truck_id_fkey" FOREIGN KEY ("truck_id") REFERENCES "trucks"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_load_id_fkey" FOREIGN KEY ("load_id") REFERENCES "loads"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_records" ADD CONSTRAINT "maintenance_records_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_records" ADD CONSTRAINT "maintenance_records_truck_id_fkey" FOREIGN KEY ("truck_id") REFERENCES "trucks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ifta_entries" ADD CONSTRAINT "ifta_entries_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
