import { NextResponse } from 'next/server';

export async function GET() {
  return NextResponse.json({
    status: 'ok',
    portal: 'admin',
    timestamp: new Date().toISOString(),
  });
}