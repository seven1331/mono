import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;

  if (email && password && password.length >= 8) {
    await prisma.user.upsert({
      where: { email },
      update: { role: "ADMIN" },
      create: { email, name: "Admin", role: "ADMIN", password: await bcrypt.hash(password, 12) }
    });
    console.log(`Администратор: ${email}`);
  } else {
    console.log("ADMIN_EMAIL / ADMIN_PASSWORD (от 8 символов) не заданы — администратор не создан.");
  }

  if ((await prisma.product.count()) === 0) {
    await prisma.product.createMany({
      data: [
        { title: "Next.js Starter Kit", price: 1990, description: "Готовый шаблон приложения на Next.js с авторизацией и базой данных." },
        { title: "Code Review Pro", price: 4900, description: "Профессиональное ревью кода вашего проекта от опытных разработчиков." },
        { title: "UI Kit Monochrome", price: 2900, description: "Набор минималистичных компонентов в чёрно-белой палитре." },
        { title: "API Boilerplate", price: 3500, description: "Структура REST API с валидацией, тестами и документацией." },
        { title: "DevOps Pack", price: 5900, description: "Конфигурации Docker, CI/CD и деплоя для командных проектов." },
        { title: "Mentor Session", price: 7900, description: "Часовая консультация с наставником по архитектуре проекта." }
      ]
    });
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
