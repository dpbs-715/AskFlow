import { z } from 'zod'

// Configure Zod before any schemas are constructed. The preview disallows dynamic code execution.
z.config({ jitless: true })
