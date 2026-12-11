import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import { pathToFileURL } from 'node:url';
import { PrismaClient } from '../src/generated/prisma/client.js';
export const DEMO_FACILITY_ID = '11111111-1111-4111-8111-111111111101';
export const DEMO_USER_IDS = {
    admin: '22222222-2222-4222-8222-222222222201',
    worker1: '22222222-2222-4222-8222-222222222202',
    worker2: '22222222-2222-4222-8222-222222222203',
    doctorApproved: '22222222-2222-4222-8222-222222222204',
    doctorPending: '22222222-2222-4222-8222-222222222205',
    patient1: '22222222-2222-4222-8222-222222222206',
    patient2: '22222222-2222-4222-8222-222222222207',
};
export const DEMO_PATIENT_IDS = {
    patient1: '33333333-3333-4333-8333-333333333301',
    patient2: '33333333-3333-4333-8333-333333333302',
};
// Demo-only fake passwords — never use in real deployments
export const DEMO_ONLY_PASSWORDS = {
    admin: 'demo-admin-pass-001',
    worker: 'demo-worker-pass-001',
    doctor: 'demo-doctor-pass-001',
    patient: 'demo-patient-pass-001',
};
export async function seedDatabase(prisma, nodeEnv = process.env.NODE_ENV) {
    if (nodeEnv === 'production') {
        throw new Error('Refusing to run demo seed script when NODE_ENV=production');
    }
    await prisma.facility.upsert({
        where: { id: DEMO_FACILITY_ID },
        update: {},
        create: {
            id: DEMO_FACILITY_ID,
            name: 'Demo Sub-Centre Alpha',
            facilityType: 'Sub-Centre (Demo)',
            locality: 'Nabha Area (Fictional)',
            isDemo: true,
        },
    });
    const [adminHash, workerHash, doctorHash, patientHash] = await Promise.all([
        bcrypt.hash(DEMO_ONLY_PASSWORDS.admin, 10),
        bcrypt.hash(DEMO_ONLY_PASSWORDS.worker, 10),
        bcrypt.hash(DEMO_ONLY_PASSWORDS.doctor, 10),
        bcrypt.hash(DEMO_ONLY_PASSWORDS.patient, 10),
    ]);
    await prisma.user.upsert({
        where: { username: 'demo.admin' },
        update: {},
        create: {
            id: DEMO_USER_IDS.admin,
            username: 'demo.admin',
            passwordHash: adminHash,
            role: 'admin',
            approvalStatus: 'approved',
            displayName: 'Demo Admin 01',
            facilityId: DEMO_FACILITY_ID,
        },
    });
    await prisma.user.upsert({
        where: { username: 'demo.worker.1' },
        update: {},
        create: {
            id: DEMO_USER_IDS.worker1,
            username: 'demo.worker.1',
            passwordHash: workerHash,
            role: 'health_worker',
            approvalStatus: 'approved',
            displayName: 'Asha Demo Worker 01',
            facilityId: DEMO_FACILITY_ID,
        },
    });
    await prisma.user.upsert({
        where: { username: 'demo.worker.2' },
        update: {},
        create: {
            id: DEMO_USER_IDS.worker2,
            username: 'demo.worker.2',
            passwordHash: workerHash,
            role: 'health_worker',
            approvalStatus: 'approved',
            displayName: 'Harjinder Demo Worker 02',
            facilityId: DEMO_FACILITY_ID,
        },
    });
    await prisma.user.upsert({
        where: { username: 'demo.doctor.approved' },
        update: {},
        create: {
            id: DEMO_USER_IDS.doctorApproved,
            username: 'demo.doctor.approved',
            passwordHash: doctorHash,
            role: 'doctor',
            approvalStatus: 'approved',
            displayName: 'Dr. Kavita Demo',
            facilityId: DEMO_FACILITY_ID,
        },
    });
    // Demo verification, not an official credential check
    await prisma.doctorProfile.upsert({
        where: { userId: DEMO_USER_IDS.doctorApproved },
        update: {},
        create: {
            userId: DEMO_USER_IDS.doctorApproved,
            fullName: 'Dr. Kavita Demo',
            qualification: 'MBBS (Fictional Demo)',
            registrationNumber: 'DEMO-PB-0041',
            registrationCouncil: 'Demo Medical Council (Fictional)',
            verificationStatus: 'verified',
            isDemoCredential: true,
            reviewedByAdminId: DEMO_USER_IDS.admin,
            reviewedAt: new Date('2026-12-10T00:00:00Z'),
            reviewNotes: 'Demo verification, not an official credential check',
        },
    });
    await prisma.user.upsert({
        where: { username: 'demo.doctor.pending' },
        update: {},
        create: {
            id: DEMO_USER_IDS.doctorPending,
            username: 'demo.doctor.pending',
            passwordHash: doctorHash,
            role: 'doctor',
            approvalStatus: 'pending',
            displayName: 'Dr. Manpreet Demo',
            facilityId: DEMO_FACILITY_ID,
        },
    });
    // Demo verification, not an official credential check
    await prisma.doctorProfile.upsert({
        where: { userId: DEMO_USER_IDS.doctorPending },
        update: {},
        create: {
            userId: DEMO_USER_IDS.doctorPending,
            fullName: 'Dr. Manpreet Demo',
            qualification: 'MBBS, MD (Fictional Demo)',
            registrationNumber: 'DEMO-PB-0089',
            registrationCouncil: 'Demo Medical Council (Fictional)',
            verificationStatus: 'pending',
            isDemoCredential: true,
            reviewNotes: 'Pending demo verification, not an official credential check',
        },
    });
    await prisma.user.upsert({
        where: { username: 'demo.patient.1' },
        update: {},
        create: {
            id: DEMO_USER_IDS.patient1,
            username: 'demo.patient.1',
            passwordHash: patientHash,
            role: 'patient',
            approvalStatus: 'approved',
            displayName: 'Simran Demo Patient',
            facilityId: DEMO_FACILITY_ID,
        },
    });
    await prisma.user.upsert({
        where: { username: 'demo.patient.2' },
        update: {},
        create: {
            id: DEMO_USER_IDS.patient2,
            username: 'demo.patient.2',
            passwordHash: patientHash,
            role: 'patient',
            approvalStatus: 'approved',
            displayName: 'Gurpreet Demo Patient',
            facilityId: DEMO_FACILITY_ID,
        },
    });
    const seedClientTime = new Date('2026-12-10T08:00:00Z');
    await prisma.patient.upsert({
        where: { id: DEMO_PATIENT_IDS.patient1 },
        update: {},
        create: {
            id: DEMO_PATIENT_IDS.patient1,
            linkedUserId: DEMO_USER_IDS.patient1,
            patientCode: 'NBH-DEMO-001',
            fullName: 'Simran Demo Patient',
            ageYears: 34,
            sex: 'female',
            villageLocality: 'Demo Ward 4, Nabha Area',
            preferredLanguage: 'en',
            createdBy: DEMO_USER_IDS.worker1,
            deviceId: 'demo-seed-device-01',
            revision: 1,
            clientCreatedAt: seedClientTime,
        },
    });
    await prisma.patient.upsert({
        where: { id: DEMO_PATIENT_IDS.patient2 },
        update: {},
        create: {
            id: DEMO_PATIENT_IDS.patient2,
            linkedUserId: DEMO_USER_IDS.patient2,
            patientCode: 'NBH-DEMO-002',
            fullName: 'Gurpreet Demo Patient',
            ageYears: 46,
            sex: 'male',
            villageLocality: 'Demo Ward 2, Nabha Area',
            preferredLanguage: 'hi',
            createdBy: DEMO_USER_IDS.worker2,
            deviceId: 'demo-seed-device-02',
            revision: 1,
            clientCreatedAt: seedClientTime,
        },
    });
}
async function runCli() {
    if (process.env.NODE_ENV === 'production') {
        throw new Error('Refusing to run demo seed script when NODE_ENV=production');
    }
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
        throw new Error('DATABASE_URL is required to run seed');
    }
    const pool = new Pool({ connectionString });
    const adapter = new PrismaPg(pool);
    const prisma = new PrismaClient({ adapter });
    try {
        await seedDatabase(prisma, process.env.NODE_ENV);
        console.log('Seeded fictional demo facility, users, doctors, and patients.');
    }
    finally {
        await prisma.$disconnect();
        await pool.end();
    }
}
const isEntrypoint = typeof process.argv[1] === 'string' && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isEntrypoint) {
    runCli().catch((error) => {
        console.error('Seed failed:', error);
        process.exit(1);
    });
}
