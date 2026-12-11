import cors from 'cors'
import express, { type Express, type Request, type Response } from 'express'
import helmet from 'helmet'

export interface AppDependencies {
  clientOrigin: string
  pingDatabase: () => Promise<void>
}

export function createApp({ clientOrigin, pingDatabase }: AppDependencies): Express {
  const app = express()

  app.use(helmet())
  app.use(
    cors({
      origin: clientOrigin,
      credentials: true,
    }),
  )
  app.use(express.json())

  app.get('/api/health', async (_req: Request, res: Response) => {
    try {
      await pingDatabase()
      res.status(200).json({ status: 'ok', database: 'ok' })
    } catch (error) {
      console.error('Database health ping failed:', error instanceof Error ? error.message : 'Unknown error')
      res.status(503).json({ status: 'error', database: 'error' })
    }
  })

  return app
}
