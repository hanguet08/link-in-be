import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { ServerResponse } from 'http';
import { AppModule } from './app.module';
import { UploadsService } from './modules/uploads/uploads.service';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const config = app.get(ConfigService);

  // Behind nginx / a load balancer, so rate limiting sees the real client IP.
  // e.g. TRUST_PROXY=1 (one proxy hop) or TRUST_PROXY=loopback
  const trustProxy = config.get<string>('TRUST_PROXY');
  if (trustProxy) {
    app.set(
      'trust proxy',
      /^\d+$/.test(trustProxy) ? Number(trustProxy) : trustProxy,
    );
  }

  app.enableCors();
  app.setGlobalPrefix('api');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  // Uploaded images: GET /uploads/<restaurantId>/<file>
  app.useStaticAssets(app.get(UploadsService).uploadDir, {
    prefix: '/uploads',
    maxAge: '30d',
    immutable: true,
    index: false,
    setHeaders: (res: ServerResponse) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
    },
  });

  const swaggerConfig = new DocumentBuilder()
    .setTitle('QOrder API')
    .setDescription('API gọi món qua QR cho quán ăn')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  SwaggerModule.setup(
    'api/docs',
    app,
    SwaggerModule.createDocument(app, swaggerConfig),
  );

  await app.listen(config.get('PORT', 3000));
}
void bootstrap();
