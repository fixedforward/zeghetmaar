import type { NextRequest, NextResponse } from 'next/server'

export async function GET(): Promise<NextResponse> {
  throw new Error('Not implemented')
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  void request
  throw new Error('Not implemented')
}

export async function PUT(request: NextRequest): Promise<NextResponse> {
  void request
  throw new Error('Not implemented')
}
