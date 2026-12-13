from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver
from langgraph.store.postgres.aio import AsyncPostgresStore
from psycopg.rows import dict_row
from psycopg_pool import AsyncConnectionPool
from sqlalchemy.ext.asyncio import (
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.orm import declarative_base
from sqlalchemy.pool import NullPool

from .config import settings

Base = declarative_base()

engine = create_async_engine(
    url=settings.SQLALCHEMY_DB_URL,
    echo=False,
    poolclass=NullPool,
    connect_args={"statement_cache_size": 0},
)

SessionLocal = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    expire_on_commit=False,
)


async def get_db():
    async with SessionLocal() as session:
        yield session


async def create_tables():
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)


class Database:
    def __init__(self):
        self.pool = None
        self.checkpointer = None
        self.store = None

    async def connect(self):
        self.pool = AsyncConnectionPool(
            conninfo=settings.LANGGRAPH_DB_URL,
            min_size=0,
            max_size=3,
            max_idle=30,
            check=AsyncConnectionPool.check_connection,
            kwargs={
                "autocommit": True,
                "prepare_threshold": 0,
                "row_factory": dict_row,
            },
            open=False,
        )

        await self.pool.open(wait=True)

        self.checkpointer = AsyncPostgresSaver(self.pool)
        self.store = AsyncPostgresStore(self.pool)

    async def setup(self):
        await self.checkpointer.setup()
        await self.store.setup()

    async def close(self):
        if self.pool:
            await self.pool.close()


langgraph_db = Database()