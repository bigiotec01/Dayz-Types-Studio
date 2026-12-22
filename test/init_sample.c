void main()
{
	Hive ce = CreateHive();
	if ( ce ) ce.InitOffline();
}

class CustomMission: MissionServer
{
	override PlayerBase CreateCharacter(PlayerIdentity identity, vector pos, ParamsReadContext ctx, string characterName)
	{
		Entity playerEnt;
		playerEnt = GetGame().CreatePlayer( identity, characterName, pos, 0, "NONE" );
		Class.CastTo( m_player, playerEnt );
		GetGame().SelectPlayer( identity, m_player );
		return m_player;
	}

	override void StartingEquipSetup(PlayerBase player, bool clothesChosen)
	{
		EntityAI itemClothing;
		EntityAI itemEnt;
		player.RemoveAllItems();
		player.GetInventory().CreateInInventory("BomberJacket_Black");
		player.GetInventory().CreateInInventory("Jeans_Black");
		itemClothing = player.FindAttachmentBySlotName( "Body" );
		if ( itemClothing )
		{
			itemEnt = itemClothing.GetInventory().CreateInInventory( "BandageDressing" );
			string frutas[] = {"Apple", "Pear", "Plum"};
			itemEnt = itemClothing.GetInventory().CreateInInventory( frutas[Math.RandomInt(0,3)] );
			itemEnt = itemClothing.GetInventory().CreateInInventory("BakedBeansCan");
			// player.GetInventory().CreateInInventory("M4A1");
		}
	}
};

Mission CreateCustomMission(string path)
{
	return new CustomMission();
}
