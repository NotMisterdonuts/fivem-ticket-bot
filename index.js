const { Client, GatewayIntentBits, Collection, EmbedBuilder, ButtonBuilder, ButtonStyle, ActionRowBuilder, ChannelType, PermissionFlagsBits } = require('discord.js');

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent,
        GatewayIntentBits.GuildMembers
    ]
});

// Configuración del bot
const config = {
    prefix: '!',
    ticketCategoryId: null, // Se configurará automáticamente
    supportRoleId: null, // Rol de soporte (opcional)
    ticketChannels: new Map() // Para rastrear tickets activos
};

client.once('ready', async () => {
    console.log(`✅ Bot conectado como ${client.user.tag}`);
    
    // Configurar comandos slash
    try {
        await client.application.commands.set([
            {
                name: 'panel',
                description: 'Enviar el panel de tickets con botones',
            },
            {
                name: 'close',
                description: 'Cerrar el ticket actual',
            },
            {
                name: 'setup',
                description: 'Configurar el sistema de tickets (Solo administradores)',
            }
        ]);
        console.log('✅ Comandos slash registrados');
    } catch (error) {
        console.error('Error al registrar comandos:', error);
    }
});

// Manejo de comandos slash
client.on('interactionCreate', async (interaction) => {
    if (!interaction.isChatInputCommand()) return;

    const { commandName, user, guild, channel } = interaction;

    switch (commandName) {
        case 'panel':
            await handleSendPanel(interaction);
            break;
        case 'close':
            await handleCloseTicket(interaction);
            break;
        case 'setup':
            await handleSetup(interaction);
            break;
    }
});

// Función para enviar panel de tickets
async function handleSendPanel(interaction) {
    const { member } = interaction;

    // Verificar permisos de administrador
    if (!member.permissions.has(PermissionFlagsBits.Administrator)) {
        return await interaction.reply({
            content: '❌ Necesitas permisos de administrador para usar este comando.',
            flags: 64 // ephemeral
        });
    }

    // Crear embed del panel
    const panelEmbed = new EmbedBuilder()
        .setTitle('🎮 Sistema de Tickets FiveM')
        .setDescription([
            'Bienvenido al sistema de soporte del servidor FiveM.',
            '',
            '**¿Necesitas ayuda con el servidor?**',
            'Selecciona el tipo de soporte que necesitas haciendo clic en uno de los botones de abajo.',
            '',
            '• **🛠️ Soporte Técnico** - Problemas de conexión, lag, crashes',
            '• **🐛 Reporte de Bugs** - Errores del servidor o scripts',
            '• **🚑 Reporte de Jugadores** - Denuncias y reportes de usuarios',
            '• **📝 Solicitud de Whitelist** - Aplicar para acceso al servidor',
            '• **🛡️ Denuncia de Staff** - Reportar comportamiento inadecuado del staff',
            '• **💬 Otros** - Cualquier otro tema relacionado con el servidor',
            '',
            '📋 *Solo puedes tener un ticket activo a la vez*',
            '⚠️ *Proporciona toda la información posible para recibir ayuda rápida*'
        ].join('\n'))
        .setColor(0x00ff00)
        .setTimestamp()
        .setFooter({ text: 'Sistema de Tickets FiveM • Haz clic en un botón para crear un ticket' });

    // Crear botones
    const buttons1 = new ActionRowBuilder()
        .addComponents(
            new ButtonBuilder()
                .setCustomId('ticket_soporte')
                .setLabel('🛠️ Soporte Técnico')
                .setStyle(ButtonStyle.Primary),
            new ButtonBuilder()
                .setCustomId('ticket_bugs')
                .setLabel('🐛 Reporte de Bugs')
                .setStyle(ButtonStyle.Danger),
            new ButtonBuilder()
                .setCustomId('ticket_jugadores')
                .setLabel('🚑 Reporte Jugadores')
                .setStyle(ButtonStyle.Secondary)
        );

    const buttons2 = new ActionRowBuilder()
        .addComponents(
            new ButtonBuilder()
                .setCustomId('ticket_whitelist')
                .setLabel('📝 Solicitud Whitelist')
                .setStyle(ButtonStyle.Success),
            new ButtonBuilder()
                .setCustomId('ticket_staff')
                .setLabel('🛡️ Denuncia Staff')
                .setStyle(ButtonStyle.Danger),
            new ButtonBuilder()
                .setCustomId('ticket_otros')
                .setLabel('💬 Otros')
                .setStyle(ButtonStyle.Secondary)
        );

    await interaction.reply({
        embeds: [panelEmbed],
        components: [buttons1, buttons2]
    });

    console.log(`📋 Panel de tickets enviado por ${interaction.user.tag}`);
}

// Función para crear tickets
async function handleCreateTicket(interaction, ticketType = 'General') {
    const { user, guild } = interaction;
    
    // Verificar si el usuario ya tiene un ticket activo
    const existingTicket = config.ticketChannels.get(user.id);
    if (existingTicket) {
        const ticketChannel = guild.channels.cache.get(existingTicket);
        if (ticketChannel) {
            return await interaction.reply({
                content: `❌ Ya tienes un ticket activo: ${ticketChannel}`,
                flags: 64 // ephemeral
            });
        } else {
            // Limpiar ticket inexistente
            config.ticketChannels.delete(user.id);
        }
    }

    // Mapear tipos de tickets
    const ticketTypes = {
        'soporte': { name: 'Soporte Técnico', emoji: '🛠️', color: 0x0099ff },
        'bugs': { name: 'Reporte de Bugs', emoji: '🐛', color: 0xff0000 },
        'jugadores': { name: 'Reporte de Jugadores', emoji: '🚑', color: 0xff6600 },
        'whitelist': { name: 'Solicitud de Whitelist', emoji: '📝', color: 0x00ff00 },
        'staff': { name: 'Denuncia de Staff', emoji: '🛡️', color: 0xff0080 },
        'otros': { name: 'Otros', emoji: '💬', color: 0x999999 }
    };

    const ticketInfo = ticketTypes[ticketType] || ticketTypes['otros'];

    try {
        // Crear categoría si no existe
        let category = guild.channels.cache.find(c => c.name === '🎫 TICKETS' && c.type === ChannelType.GuildCategory);
        if (!category) {
            category = await guild.channels.create({
                name: '🎫 TICKETS',
                type: ChannelType.GuildCategory,
            });
            config.ticketCategoryId = category.id;
        }

        // Crear canal del ticket
        const ticketChannel = await guild.channels.create({
            name: `ticket-${user.username}`,
            type: ChannelType.GuildText,
            parent: category.id,
            permissionOverwrites: [
                {
                    id: guild.id, // @everyone
                    deny: [PermissionFlagsBits.ViewChannel],
                },
                {
                    id: user.id, // Usuario que creó el ticket
                    allow: [
                        PermissionFlagsBits.ViewChannel,
                        PermissionFlagsBits.SendMessages,
                        PermissionFlagsBits.ReadMessageHistory
                    ],
                },
                {
                    id: client.user.id, // Bot
                    allow: [
                        PermissionFlagsBits.ViewChannel,
                        PermissionFlagsBits.SendMessages,
                        PermissionFlagsBits.ManageChannels
                    ],
                }
            ],
        });

        // Guardar ticket activo
        config.ticketChannels.set(user.id, ticketChannel.id);

        // Crear embed de bienvenida personalizado según tipo
        let description = [
            `Hola ${user}, gracias por contactarnos.`,
            '',
            `**Tipo de ticket:** ${ticketInfo.name}`,
            '**Estado:** Abierto',
            ''
        ];

        // Agregar instrucciones específicas según el tipo de ticket
        switch (ticketType) {
            case 'soporte':
                description.push(
                    '**Por favor proporciona la siguiente información:**',
                    '• Descripción detallada del problema',
                    '• ¿Cuándo ocurrió?',
                    '• Mensaje de error (si lo hay)',
                    '• Tu ID en el juego'
                );
                break;
            case 'bugs':
                description.push(
                    '**Para reportar un bug, incluye:**',
                    '• Pasos para reproducir el bug',
                    '• Qué esperabas que pasara',
                    '• Qué pasó en realidad',
                    '• Screenshots o videos (si es posible)'
                );
                break;
            case 'jugadores':
                description.push(
                    '**Para reportar un jugador, incluye:**',
                    '• Nombre/ID del jugador reportado',
                    '• Razón del reporte',
                    '• Evidencia (screenshots, videos)',
                    '• Fecha y hora del incidente'
                );
                break;
            case 'whitelist':
                description.push(
                    '**Para solicitar whitelist, proporciona:**',
                    '• Tu edad',
                    '• Experiencia previa en FiveM/GTA RP',
                    '• ¿Por qué quieres unirte a nuestro servidor?',
                    '• Tu Discord completo (Usuario#0000)'
                );
                break;
            case 'staff':
                description.push(
                    '**Para reportar staff, incluye:**',
                    '• Nombre del staff member',
                    '• Descripción detallada del comportamiento',
                    '• Evidencia (screenshots, logs)',
                    '• Testigos del incidente'
                );
                break;
            default:
                description.push(
                    'Un miembro del equipo de soporte te atenderá pronto.',
                    'Por favor, describe tu consulta o problema con el mayor detalle posible.'
                );
        }

        const welcomeEmbed = new EmbedBuilder()
            .setTitle(`${ticketInfo.emoji} Ticket Creado - ${ticketInfo.name}`)
            .setDescription(description.join('\n'))
            .setColor(ticketInfo.color)
            .setTimestamp()
            .setFooter({ text: 'Sistema de Tickets FiveM' });

        // Botón para cerrar ticket
        const closeButton = new ButtonBuilder()
            .setCustomId('close_ticket')
            .setLabel('🔒 Cerrar Ticket')
            .setStyle(ButtonStyle.Danger);

        const row = new ActionRowBuilder().addComponents(closeButton);

        await ticketChannel.send({
            content: `${user}`,
            embeds: [welcomeEmbed],
            components: [row]
        });

        // Responder al usuario
        await interaction.reply({
            content: `✅ Tu ticket de **${ticketInfo.name}** ha sido creado: ${ticketChannel}`,
            flags: 64 // ephemeral
        });

        console.log(`🎫 Ticket ${ticketInfo.name} creado: ${ticketChannel.name} por ${user.tag}`);

    } catch (error) {
        console.error('Error al crear ticket:', error);
        await interaction.reply({
            content: '❌ Error al crear el ticket. Inténtalo de nuevo.',
            flags: 64 // ephemeral
        });
    }
}

// Función para cerrar tickets
async function handleCloseTicket(interaction) {
    const { user, channel, guild } = interaction;

    // Verificar si es un canal de ticket
    if (!channel.name.startsWith('ticket-')) {
        return await interaction.reply({
            content: '❌ Este comando solo se puede usar en canales de tickets.',
            flags: 64 // ephemeral
        });
    }

    try {
        // Crear embed de cierre
        const closeEmbed = new EmbedBuilder()
            .setTitle('🔒 Ticket Cerrado')
            .setDescription(`Ticket cerrado por ${user.tag}`)
            .setColor(0xff0000)
            .setTimestamp();

        await interaction.reply({ embeds: [closeEmbed] });

        // Remover el ticket de la lista activa
        for (const [userId, channelId] of config.ticketChannels.entries()) {
            if (channelId === channel.id) {
                config.ticketChannels.delete(userId);
                break;
            }
        }

        // Esperar 5 segundos antes de eliminar el canal
        setTimeout(async () => {
            try {
                // Verificar si el canal aún existe antes de eliminarlo
                const channelExists = guild.channels.cache.has(channel.id);
                if (channelExists) {
                    await channel.delete('Ticket cerrado');
                    console.log(`🗑️ Canal de ticket eliminado: ${channel.name}`);
                } else {
                    console.log(`⚠️ Canal de ticket ya no existe: ${channel.name}`);
                }
            } catch (error) {
                console.error('Error al eliminar canal:', error);
            }
        }, 5000);

    } catch (error) {
        console.error('Error al cerrar ticket:', error);
        await interaction.reply({
            content: '❌ Error al cerrar el ticket.',
            flags: 64 // ephemeral
        });
    }
}

// Función de configuración
async function handleSetup(interaction) {
    const { member, guild } = interaction;

    // Verificar permisos de administrador
    if (!member.permissions.has(PermissionFlagsBits.Administrator)) {
        return await interaction.reply({
            content: '❌ Necesitas permisos de administrador para usar este comando.',
            flags: 64 // ephemeral
        });
    }

    try {
        // Crear o verificar categoría de tickets
        let category = guild.channels.cache.find(c => c.name === '🎫 TICKETS' && c.type === ChannelType.GuildCategory);
        if (!category) {
            category = await guild.channels.create({
                name: '🎫 TICKETS',
                type: ChannelType.GuildCategory,
            });
        }
        config.ticketCategoryId = category.id;

        const setupEmbed = new EmbedBuilder()
            .setTitle('⚙️ Sistema de Tickets Configurado')
            .setDescription([
                '✅ Sistema de tickets configurado correctamente',
                '',
                '**Comandos disponibles:**',
                '• `/panel` - Enviar panel con botones para tickets',
                '• `/close` - Cerrar ticket actual',
                '• `/setup` - Reconfigurar sistema (Solo admin)',
                '',
                '**Uso recomendado:**',
                '1. Usa `/panel` para enviar el panel con botones',
                '2. Los usuarios hacen clic en los botones para crear tickets',
                '',
                `**Categoría:** ${category.name}`,
                `**ID Categoría:** ${category.id}`
            ].join('\n'))
            .setColor(0x00ff00)
            .setTimestamp();

        await interaction.reply({ embeds: [setupEmbed] });
        console.log('⚙️ Sistema de tickets configurado');

    } catch (error) {
        console.error('Error en setup:', error);
        await interaction.reply({
            content: '❌ Error al configurar el sistema de tickets.',
            flags: 64 // ephemeral
        });
    }
}

// Manejo de botones
client.on('interactionCreate', async (interaction) => {
    if (!interaction.isButton()) return;

    const { customId } = interaction;

    if (customId === 'close_ticket') {
        await handleCloseTicket(interaction);
    } else if (customId.startsWith('ticket_')) {
        const ticketType = customId.replace('ticket_', '');
        await handleCreateTicket(interaction, ticketType);
    }
});

// Manejo de errores
process.on('unhandledRejection', error => {
    console.error('Error no manejado:', error);
});

// Iniciar el bot
const token = process.env.DISCORD_BOT_TOKEN;
if (!token) {
    console.error('❌ No se encontró el token del bot. Asegúrate de configurar DISCORD_BOT_TOKEN');
    process.exit(1);
}

client.login(token).catch(error => {
    console.error('❌ Error al conectar el bot:', error);
    process.exit(1);
});